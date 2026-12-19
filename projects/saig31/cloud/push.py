import io,subprocess,tarfile,uuid
from pathlib import Path
here=Path(__file__).resolve().parent
buf=io.BytesIO()
with tarfile.open(fileobj=buf,mode='w:gz') as tar:
    root=here.parent.parent
    tar.add(here.parent/'open_agent.py',arcname='open_agent.py')
    tar.add(here.parent/'interview.py',arcname='interview.py')
    tar.add(here.parent/'research.py',arcname='research.py')
    for name in ['__init__.py','local.py','memory.py','scenes.py','engine.py','grounding.py','model.py','data/consult.json']:
        tar.add(root/'saig_core'/name,arcname='saig_core/'+name)
    for name in ['httpx','httpcore','h11','anyio','certifi','idna','typing_extensions.py']:
        tar.add(root/'state'/'saig31-httpx'/name,arcname='libs/'+name)
    for f in [here.parent/'server.py',here/'install.sh',here/'saig31.caddy',here/'saig31.service']:
        tar.add(f,arcname=f.name)
path='/root/saig31-'+uuid.uuid4().hex[:10]
subprocess.run(['ssh','-o','BatchMode=yes','isif-admin',f'set -e; umask 077; mkdir {path}; cd {path}; tar xzf -; bash install.sh'],input=buf.getvalue(),check=True)
