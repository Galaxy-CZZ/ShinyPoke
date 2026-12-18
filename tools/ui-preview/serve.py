from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import os
here=Path(__file__).resolve().parent
preview=here.parents[1]/'output/ui-client'
port=int(os.environ.get('SHINY_PREVIEW_PORT','8137'))
os.chdir(here.parents[1]/'battle/release')
class Handler(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  source=Path(super().translate_path(path))
  rel=source.relative_to(Path.cwd())
  if rel.parts[:1]==('assets',) and (preview/rel).is_file(): return str(preview/rel)
  return str(source)
 def do_GET(self):
  url=self.path.split('?')[0]
  if url in ('/','/index.html','/room.png','/skin.js'):
   data=(here/url[1:]).read_bytes() if url in ('/room.png','/skin.js') else ((preview/'index.html') if (preview/'index.html').exists() else Path('index.html')).read_bytes().replace(b'</body>',b'<script src="/skin.js"></script></body>')
   self.send_response(200)
   self.send_header('Content-Type',self.guess_type(url) if url!='/' else 'text/html')
   self.send_header('Content-Length',str(len(data)))
   self.send_header('Cache-Control','no-store')
   self.end_headers()
   self.wfile.write(data)
  else: super().do_GET()
 def log_message(self,*args): pass
if __name__ == '__main__':
 import sys, webbrowser
 url = f'http://127.0.0.1:{port}/'
 ThreadingHTTPServer.allow_reuse_address = False
 try:
  server = ThreadingHTTPServer(('127.0.0.1',port),Handler)
 except OSError as exc:
  if getattr(exc, 'winerror', None) != 10048 or '--open' not in sys.argv:
   raise
  from urllib.request import urlopen
  with urlopen(url, timeout=3) as response:
   if b'<script src="/skin.js">' not in response.read():
    raise exc
  webbrowser.open(url)
 else:
  print('ShinyPoke UI preview', url, 'Keep this window open. Ctrl+C to stop.')
  if '--open' in sys.argv:
   webbrowser.open(url)
  with server:
   server.serve_forever()
