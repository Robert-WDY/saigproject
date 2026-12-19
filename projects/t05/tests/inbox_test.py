"""Independent write and read credentials, isolated tasks and explicit revocation."""
from pathlib import Path
import sys,base64,io
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from PIL import Image
from site_inbox import handle
from studio import Reject
def denied(fn):
 try:fn()
 except Reject:return
 raise AssertionError('unexpected access')
def check():
 a=handle('open','',dict(site='A'))
 b=handle('open','',dict(site='B'))
 buf=io.BytesIO()
 Image.new('RGB',(60,75),'#805128').save(buf,'JPEG')
 image='data:image/jpeg;base64,'+base64.b64encode(buf.getvalue()).decode()
 packet={'spot':'P02','url':image}
 denied(lambda:handle('send',b['drop'],packet))
 denied(lambda:handle('read',a['drop'],{}))
 denied(lambda:handle('send',a['owner'],packet))
 denied(lambda:handle('send',a['drop'],dict(spot='P01',url='data:image/jpeg;base64,MTIz')))
 handle('send',a['drop'],packet)
 assert handle('read',a['owner'],{})['items'][0]['spot']=='P02'
 assert not handle('read',a['owner'],dict(after=1))['items']
 assert not handle('read',b['owner'],{})['items']
 for box in (a,b):handle('close',box['owner'],{})
 denied(lambda:handle('send',a['drop'],packet))
 denied(lambda:handle('read',a['owner'],{}))
 print('inbox OK')
if __name__=='__main__':check()

