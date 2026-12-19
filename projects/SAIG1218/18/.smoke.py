import tempfile,subprocess,zipfile,sys,os
from pathlib import Path
base=Path.cwd().resolve()
for n in [19,18]:
 root=(base.parent/str(n)).resolve()
 assert root.parent==base.parent
 with tempfile.TemporaryDirectory(prefix='.clean-check-',dir=root) as d:
  dest=Path(d).resolve()
  assert dest.parent==root and dest.name.startswith('.clean-check-')
  with zipfile.ZipFile(root/'交付.zip') as z:
   assert all((dest/name).resolve().is_relative_to(dest) for name in z.namelist())
   z.extractall(dest)
  def go(*args):subprocess.run(args,cwd=dest,check=True)
  if n==19:
   go(sys.executable,'tests/check.py')
  else:
   go(str(dest/'runtime/python.exe'),'-B','tests/recognize.py')
   go('node','tests/check.cjs')
   go(str(dest/'runtime/python.exe'),'-B','tests/extra.py','verify')
   go('node','tests/score.cjs','verify')
