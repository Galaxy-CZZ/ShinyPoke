from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import os
here=Path(__file__).resolve().parent
os.chdir(here.parents[1]/'battle/release')
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  url=self.path.split('?')[0]
  if url in ('/','/index.html','/room.png','/skin.js'):
   data=(here/url[1:]).read_bytes() if url in ('/room.png','/skin.js') else Path('index.html').read_bytes().replace(b'</body>',b'<script src="/skin.js"></script></body>')
   self.send_response(200)
   self.send_header('Content-Type',self.guess_type(url) if url!='/' else 'text/html')
   self.send_header('Content-Length',str(len(data)))
   self.send_header('Cache-Control','no-store')
   self.end_headers()
   self.wfile.write(data)
  else: super().do_GET()
 def log_message(self,*args): pass
ThreadingHTTPServer(('127.0.0.1',8137),Handler).serve_forever()
