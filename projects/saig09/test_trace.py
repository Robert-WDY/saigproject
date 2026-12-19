import io, json, zipfile
from trace_server import BASE, rows, find, pack

groups={d['sha256'][:12]:(int(d['path'].split('/')[1].split('.')[0])-1)//4
        for d in json.loads((BASE/'frames.json').read_text('utf8')) if d['path'].startswith('sequence/')}
assert len(rows)==28
matches=0
for row in rows:
    key=row['id']
    items=find(key)['items']
    assert len({x['camera'] for x in items})==4
    assert items==sorted(items,key=lambda x:x['time'])
    for x in items:
        if x['id']!=key and groups[x['id']]==groups[key]:
            matches+=1
    z=zipfile.ZipFile(io.BytesIO(pack(dict(anchor=key,ids=[key],note='仅起始图'))))
    assert len(z.namelist())==2 and z.testzip() is None
print(f'开发图配对 {matches}/84，28 次单张导出通过。非独立盲测。')
assert matches==84
