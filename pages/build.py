"""Generate an allowlisted, project-relative GitHub Pages site."""
from pathlib import Path
import gzip, json, shutil, sys, zipfile, re
from collections import defaultdict

source=Path(__file__).resolve().parent
root=source.parent
out=root/'docs'
(out/'classic').mkdir(exist_ok=True,parents=True)
(out/'data').mkdir(exist_ok=True)
endpoint=sys.argv[1].rstrip('/') if len(sys.argv)>1 else ''
if endpoint and not re.fullmatch(r'https://[A-Za-z0-9.-]+',endpoint):
    raise SystemExit('Expected the https origin of the live Worker')
(out/'.nojekyll').touch()
(out/'client.js').write_text('window.liveServer='+json.dumps(endpoint)+';\n'+(source/'client.js').read_text())
for name in ['city.svg','style.css']:
    shutil.copy(root/name,out/name)
for file in (root/'classic').iterdir():
    if file.suffix in ('.ttf','.png','.txt','.svg','.css'):
        shutil.copy(file,out/'classic'/file.name)

def convert(name,target):
    s=(root/name).read_text()
    for before,after in [
        ("location.pathname==='/archive'","location.pathname.endsWith('/archive.html')"),
        ("location.pathname.includes('/Help/')","location.pathname.endsWith('/help.html')"),
        ('"/m/wiki/Help/Index"','"help.html"'),('"/archive"','"archive.html"'),
        ('"/m/index','"index.html'),('"/index"','"desktop.html"'),('href="/"','href="index.html"'),
        ('"/classic/','"classic/'),('"/city.svg','"city.svg'),('"/style.css','"style.css'),
        ('<script src="/app.js">','<script src="app.js">'),
        ('<script src=', '<script src="client.js"></script><script src='),
        ("await (await fetch('/stops')).json()","await arrivals.stops()"),
        ("fetch('/stops').then(r=>r.json())","arrivals.stops()"),
        ("await (await fetch('/board/'+id)).json()","await arrivals.board(id)"),
        ("await (await fetch('/board/'+close[i][0])).json()","await arrivals.board(close[i][0])"),
        ("const response=await fetch('/board/'+selected[0])\n   const data=await response.json()","const data=await arrivals.board(selected[0])"),
        ('<title>busETA</title>','<title>busETA · Unofficial Metrobus tracker</title>'),
        ('Independent recreation ·','Unofficial tracker · WMATA data ·'),
        ('<div id="mainbox">','<div id="mainbox"><small style="padding:0 1em .5em">Independent tracker · Not affiliated with WMATA</small>')]:
        s=s.replace(before,after)
    (out/target).write_text(s)
convert('classic/mobile.js','classic/mobile.js')
convert('classic/mobile.html','index.html')
for page in ['archive.html','help.html']:
    shutil.copy(out/'index.html',out/page)
convert('index.html','desktop.html')
convert('app.js','app.js')
def write(name,b):
    (out/'data'/(name+'.json.gz')).write_bytes(gzip.compress(b,compresslevel=6,mtime=0))
with zipfile.ZipFile(root/'data.zip') as z:
    groups=defaultdict(list)
    for member in z.namelist():
        if member.isdigit():groups[member[:5]].append(member)
        else:write(member,z.read(member))
    for prefix,ids in groups.items():
        write(prefix,b'{'+b','.join(b'"'+i.encode()+b'":'+z.read(i) for i in ids)+b'}')
