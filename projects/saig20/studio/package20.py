from pathlib import Path
import zipfile,io,hashlib,sys
def package(src,root):
 target=root/'final20.zip'
 with zipfile.ZipFile(src) as old,zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as z:
  def add(name,data):
   f=zipfile.ZipInfo('陶仙居-第20题/'+name,(2026,12,18,16,0,0));f.compress_type=zipfile.ZIP_DEFLATED
   z.writestr(f,data)
  for f in old.namelist():
   n=f.split('/',1)[1]
   if n.startswith('02_小红书/') or ('A2-' in n and n.startswith(('01_','03_'))) or (n.startswith('03_') and n.endswith('.txt')):
    add(n,old.read(f))
  for key,n in [('01_门店印刷/A3-03-过早菜单.pdf','food.pdf'),('01_门店印刷/A3-03-过早菜单.png','food.png'),('03_可编辑源文件/A3-03-过早菜单.svg','food.svg'),('04_演示/五分钟讲解稿.txt','speech.txt'),('使用说明.txt','notes.txt')]:
   add(key,(root/n).read_bytes())
  for i,title in enumerate(['成品总览','门口海报','取餐海报','过早菜单','六图文案']):
   add(f'04_演示/关键截图/0{i+1}-{title}.jpg',(root/f'screen{i}.jpg').read_bytes())
 with zipfile.ZipFile(target) as z:
  assert z.testzip() is None
  assert len([n for n in z.namelist() if n.endswith('.svg')])==3
  assert len([n for n in z.namelist() if '/02_' in n and n.endswith('.png')])==6
  print(len(z.namelist()),target.stat().st_size,hashlib.sha256(target.read_bytes()).hexdigest())
if __name__=='__main__':package(Path('saig20.zip'),Path('.'))
