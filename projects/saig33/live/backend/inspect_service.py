"""Run under the service account. Read only summary counters and health, never letter contents."""
from pathlib import Path
import os,sqlite3,datetime as dt,json,urllib.request
def snapshot():
    now=dt.datetime.now(dt.timezone(dt.timedelta(hours=8)))
    root=Path(os.environ.get('STATE_DIRECTORY','/var/lib/saig33-letter'))
    uri=(root/'capsule.sqlite').resolve().as_uri()+'?mode=ro'
    sql=sqlite3.connect(uri,uri=True,timeout=3)
    try:
        sql.execute('PRAGMA query_only=ON')
        sql.execute('BEGIN')
        totals=sql.execute('SELECT count(*),coalesce(sum(size),0) FROM cards').fetchone()
        usage=dict(sql.execute("SELECT kind,used FROM daily_quota WHERE day=? AND kind in ('llm','img')",(now.date().isoformat(),)))
    finally:
        sql.close()
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open('http://127.0.0.1:19333/health',timeout=3) as f:
        status=json.load(f)
    return dict(time=now.strftime('%Y-%m-%d %H:%M:%S'),online=status.get('ok') is True,configured=status.get('ai') is True,
                llm=int(usage.get('llm',0)),img=int(usage.get('img',0)),cards=int(totals[0]),size=int(totals[1]))
if __name__=='__main__':
    print(json.dumps(snapshot()))
