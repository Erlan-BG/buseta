"""Launch a loopback-only copy with an optional key kept in memory."""
import getpass
import os
import webbrowser
import server

if not server.key:
    server.key = getpass.getpass('WMATA API key (Enter for schedules only): ').strip()
port = int(os.getenv('PORT','8000'))
with server.http.server.ThreadingHTTPServer(('127.0.0.1',port),server.Handler) as app:
    url=f'http://127.0.0.1:{port}/'
    print('BusETA running at',url,'— Ctrl+C to stop.')
    webbrowser.open(url)
    try:
        app.serve_forever()
    except KeyboardInterrupt:
        pass
