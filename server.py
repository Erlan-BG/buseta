import datetime as dt
import http.server, json, os, re, time, urllib.request, zipfile
from realtime import Feed
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit

root = Path(__file__).parent
data = zipfile.ZipFile(root/'data.zip')
calendar, exceptions, info = json.loads(data.read('calendar'))
key = os.getenv('WMATA_API_KEY','').strip()
if not key and os.environ.get('WMATA_KEY_FILE'):
    key = Path(os.environ['WMATA_KEY_FILE']).read_text().strip()
feed = Feed(data)
east = ZoneInfo('America/New_York')

@lru_cache(16)
def active(day):
    date = day.strftime('%Y%m%d')
    ids = {r[0] for r in calendar if r[8]<=date<=r[9] and r[day.weekday()+1]=='1'}
    for service,d,kind in exceptions:
        if d==date:
            (ids.add if kind=='1' else ids.discard)(service)
    return ids

def scheduled(stop, now):
    groups = json.loads(data.read(stop))
    rows = []
    for offset in (-1,0,1):
        day = now.date()+dt.timedelta(days=offset)
        base = dt.datetime.combine(day,dt.time(12),east).timestamp()-43200
        services = active(day)
        for route,service,dest,times in groups:
            if service in services:
                rows.extend([base+t, route, dest] for t in times if now.timestamp()<=base+t<now.timestamp()+86400)
    return sorted(rows)[:60]

def board(stop):
    reason='No live API key'
    if key:
        result=feed.get(stop,key)
        if result['live']:
            return result
        reason=result['reason']
    now=dt.datetime.now(east)
    if not info[0][3]<=now.strftime('%Y%m%d')<=info[0][4]:
        return dict(rows=[],live=False,reason='Schedule outside its valid dates')
    return dict(rows=scheduled(stop,now),live=False,reason=reason)

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/stops':
            body=data.read('index')
            kind='application/json'
        elif re.fullmatch('/board/[0-9]{7}',path) and path[7:] in data.NameToInfo:
            body=json.dumps(board(path[7:])).encode()
            kind='application/json'
        elif path in ('/', '/m/', '/m/index', '/archive', '/m/wiki/Help/Index'):
            body=(root/'classic/mobile.html').read_bytes()
            kind='text/html'
        elif re.fullmatch(r'/classic/[A-Za-z0-9_-]+\.(?:svg|js|css|png|ttf)',path) and (root/path[1:]).is_file():
            body=(root/path[1:]).read_bytes()
            kind={'svg':'image/svg+xml','js':'text/javascript','css':'text/css','ttf':'font/ttf','png':'image/png'}[path.split('.')[-1]]
        elif path in ['/index','/desktop','/city.svg','/app.js','/style.css']:
            if path in ('/index','/desktop'):path='/'
            body=(root/(path[1:] or 'index.html')).read_bytes()
            kind={'/':'text/html','/city.svg':'image/svg+xml','/app.js':'text/javascript','/style.css':'text/css'}[path]
        else:return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

if __name__=='__main__':
    http.server.ThreadingHTTPServer((os.getenv('HOST','127.0.0.1'),int(os.getenv('PORT','8000'))),Handler).serve_forever()
