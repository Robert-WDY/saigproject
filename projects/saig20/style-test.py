from studio.smoke import post
import time
if not any(i['status'] in ('matching','painting') for i in post('history')[1]['items']):
 import subprocess,sys
 subprocess.run([sys.executable,'studio/ship.py'],check=True)
 print(post('create',brief='斜俯视白碗鱼籽炸酱面，米白水彩纸，明快的晨光，配色以青绿和赭石为主。',ref='bowl',style=1)[0])
