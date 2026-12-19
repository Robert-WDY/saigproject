"""Bundle the pinned MicroPython port for a browser that must work offline.
From tmp/ab: npm pack @micropython/micropython-webassembly-pyscript@1.29.0-6 --ignore-scripts
"""
from pathlib import Path
import base64,tarfile,hashlib,json
root=Path(__file__).resolve().parents[1]
web=root/'web/review'
tgz=root/'tmp/ab/micropython-micropython-webassembly-pyscript-1.29.0-6.tgz'
expected='kLwGPJFsLY/2aUPmzZxpvauFSmKc0SlJWVvvEttULR0poVQ6W9HV//1fUJyxrGWAxCVDw9aYqJ0LAog0ZLjYVA=='
assert base64.b64encode(hashlib.sha512(tgz.read_bytes()).digest()).decode()==expected
with tarfile.open(tgz) as z:
 js=z.extractfile('package/micropython.mjs').read().decode()
 wasm=base64.b64encode(z.extractfile('package/micropython.wasm').read()).decode()
js=js.replace('import.meta.url','location.href').replace('export default _createMicroPythonModule;','').replace('export async function loadMicroPython','async function loadMicroPython')
js=js.replace('let Module={locateFile:', 'let Module={instantiateWasm:(info,receive)=>receive(new WebAssembly.Instance(options.compiled,info)),locateFile:')
bundle="""// @micropython/micropython-webassembly-pyscript 1.29.0-6 (MIT). See MicroPython-LICENSE.txt.
// Stock WASM embedded here to avoid any network request while handling artwork.
const printInterpreter=(()=>{
"""+js+"""
 let ready;
 return function start(){
  if(!ready)ready=WebAssembly.compile(Uint8Array.from(atob('"""+wasm+"""'),c=>c.charCodeAt(0))).then(compiled=>loadMicroPython({compiled,heapsize:16777216,pystack:32768}));
  return ready
 }
})();
"""
(web/'stpython.js').write_text(bundle,'utf8')
if (root/'tools/print_local.py').exists():
 (web/'stsource.js').write_text("const printSource="+json.dumps((root/'tools/print_local.py').read_text('utf8'),ensure_ascii=False)+";\n",'utf8')

(web/'stsource.js').write_text((web/'stsource.js').read_text('utf8')+"const fontNotice="+json.dumps((root/'demo/OFL.txt').read_text('utf8'))+";\n",'utf8')
