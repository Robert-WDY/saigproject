import sys, re, hashlib, asyncio, ssl, httpx, json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from research import safe_doc,plain,get
def sha(data):return hashlib.sha256(data).hexdigest()
def compact(s):return re.sub(r'\s+','',s)
async def check(rows):
 cache={}
 async with httpx.AsyncClient(verify=ssl.create_default_context(),follow_redirects=False,trust_env=False) as client:
  async def read(url):
   for attempt in range(3):
    try:
     if re.fullmatch('https://openalex.org/W[0-9]+',url):
      data=json.loads(await get(client,'https://api.openalex.org/works/'+url.rsplit('/',1)[1]))
      cache[url]=' '.join(w for _,w in sorted((pos,w) for w,ls in data['abstract_inverted_index'].items() for pos in ls))
     else:
      if url.startswith('https://www.odoo.com/blog/customer-reviews-6/'):
       from open_agent import blog
       body=await asyncio.to_thread(blog,url)
      else:
       assert safe_doc(url)
       body=await get(client,url)
      a=re.search(r'<(?:article|main)\b[^>]*>(.*?)</(?:article|main)>',body,re.S|re.I)[1]
      a=re.sub(r'<(script|nav|style|pre|aside|footer)\b[^>]*>.*?</\1>','',a,flags=re.I|re.S)
      cache[url]='\n'.join(plain(t) for t in re.findall(r'<p\b[^>]*>(.*?)</p>',a,re.I|re.S))
     return
    except Exception as exc:
     if attempt==2:print(type(exc).__name__,url,flush=True)
     else:await asyncio.sleep(1)
  urls=list(dict.fromkeys(x['url'] for row in rows for x in row['checks']))
  for k in range(0,len(urls),5):await asyncio.gather(*(read(url) for url in urls[k:k+5]))
  for row in rows:
   for x in row['checks']:
    doc=cache.get(x['url'],'')
    x['quote_verified']=compact(x['quote']) in compact(doc)
    x['rechecked_hash']=sha(doc.encode()) if doc else None
    x['same_hash']=x['hash']==x['rechecked_hash']
    if not x['same_hash'] or not x['quote_verified']:print(row['name'],x['title'],x['quote_verified'],x['same_hash'])
 return len(urls)
if __name__=='__main__':
 root=Path(__file__).parent
 data=json.loads((root/'www/open-samples.js').read_text().split('const openSamples=')[1].rstrip(';\n'))
 rows=[dict(name=d['name'],checks=d['result']['sources']) for d in data]
 if '--live' in sys.argv:
  a=json.loads((root/'验收/开放访谈.json').read_text())['body']['r']['agent']
  rows.append(dict(name='公网访谈',checks=a['sources']))
 if '--both' in sys.argv:
  a=json.loads((root/'验收/开放选择.json').read_text())['body']['r']['agent']
  rows.append(dict(name='公网逐项选择',checks=a['sources']))
 n=asyncio.run(check(rows))
 out=root/'开放版交付/自查'
 out.mkdir(parents=True,exist_ok=True)
 (out/'引用复查.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
 print(n,'unique URLs',sum(len(r['checks']) for r in rows),'quotes')
 assert all(s['quote_verified'] and s['same_hash'] for r in rows for s in r['checks'])
