"""Run with Python 3.14 plus node playwright and Chromium, from project root."""
from pathlib import Path
import sys, os, time, subprocess, urllib.request, urllib.error
root=Path(__file__).resolve().parents[1]
os.chdir(root)
url='http://127.0.0.1:18218/'
with subprocess.Popen([str(root/'runtime/python.exe'),'-B','server.py'], stdout=subprocess.PIPE) as server:
 try:
  assert b'127.0.0.1:18218' in server.stdout.readline()
  http=urllib.request.build_opener(urllib.request.ProxyHandler({}))
  assert http.open(url).read()==(root/'web/index.html').read_bytes()
  for path,status,data in [('server.py',404,None),('listen',403,b'abc'),('tests/1.wav',404,None)]:
   try:http.open(url+path,data=data)
   except urllib.error.HTTPError as e:assert e.code==status
   else:assert False
  print('Local server restrictions OK')
  subprocess.run(['node','tests/check.cjs'],check=True)
  subprocess.run([sys.executable,'tests/verify.py'],check=True)
  subprocess.run(['node','tests/regression.cjs'],check=True)
  subprocess.run(['node','tests/browser.cjs'],check=True)
  subprocess.run(['node','tests/mic.cjs'],check=True)
  subprocess.run(['node','tests/print.cjs'],check=True)
 finally:server.terminate();server.wait()

