"""Only a single authorized card enters the offline SAIG core for a turn."""
from core_local import Scene, check
from dataclasses import dataclass

@dataclass(frozen=True)
class Proof:
    peer: str
    key: str
    source: str
    line: str

def retrieve(peer,key,title,value):
    # Never pass a profile, chat history or a user-supplied search string.
    scene=Scene('豚豚','仅限当次公开字段',[dict(key=key,title=title,text=value)])
    docs=scene.search(title,limit=1)
    if not docs or docs[0]['key']!=key:
        return None
    doc=docs[0]
    return Proof(peer,key,doc['id'],f"主人的{doc['title']}是{doc['text']}。[{doc['id']}]")

def verify(proof,peer,key,title,value):
    if not isinstance(proof,Proof) or type(proof.line)!=str:
        return False
    # Rebuild from trusted data. The core checks references, numbers and consistency.
    pool={'S1':dict(id='S1',key=key,title=title,text=value)}
    refs=check(proof.line,pool)
    if refs!=[pool['S1']]:
        return False
    # The application's stricter contract also requires the exact subject and words.
    return proof==Proof(peer,key,'S1',f'主人的{title}是{value}。[S1]')
