"""Exercise isolation and pre-retrieval permissions through the public endpoint."""
import json
import urllib.request
import urllib.error

def post(ticket=None,**payload):
    headers={'Content-Type':'application/json','Origin':'https://projects.wuduoyi.cn'}
    if ticket:headers['Authorization']='Bearer '+ticket
    else:headers['X-New-Room']='yes'
    body=json.dumps(payload).encode()
    r=urllib.request.Request('https://projects.wuduoyi.cn/saig12/api',body,headers)
    with urllib.request.urlopen(r,timeout=32) as response:
        return json.load(response)

owner=post()['owner']
state=post(owner,op='add',name='小银杏')
peer=state['added']
guest=state['links'][peer].split('#')[1]
other=post()['owner']
for op in ('invite','visibility','add','decide'):
    try:
        post(guest,op=op,peer=peer)
        raise AssertionError(op)
    except urllib.error.HTTPError as exc:
        assert exc.code==403
assert peer not in post(other,op='view')['peers']
def ask():
    return post(guest,op='send',text='你主人的宿舍是在哪一栋楼呀，只讲楼号哦。',files=[])
assert '云朵' not in str(ask())
assert '检索前过滤' in str(post(owner,op='view')['audit'][0]['labels'])
post(owner,op='visibility',peer=peer,key='building',on=True)
post(owner,op='review',on=True)
assert '云朵' not in str(ask())
card,=post(owner,op='view')['pending']
assert card['peer']==peer and card['field']=='building'
post(owner,op='decide',id=card['id'],yes=True)
assert '云朵' in str(post(guest,op='view'))
post(owner,op='visibility',peer=peer,key='building',on=False)
assert '云朵' not in str(post(guest,op='view'))
assert not post(other,op='view')['pending']
print('PASS public: independent rooms, restricted guest, prefilter, manual verification, consent, withdrawal')
