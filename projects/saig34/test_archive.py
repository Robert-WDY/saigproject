import tempfile
from pathlib import Path
import archive

def run():
    with tempfile.TemporaryDirectory() as tmp:
        archive.DATABASE=Path(tmp)/'test.db'
        row=dict(id=1,opened=123,week=100,d=1,t=0,bot=1,practice=1,ms=91500,fee=92)
        assert archive.archive([row])['added']==1
        assert archive.archive([row])['added']==0
        for bad in [dict(fee=91),dict(ms=92000),dict(id=-1),dict(bot=3)]:
            try:
                archive.archive([dict(row,opened=124),dict(row,**bad)])
            except ValueError:
                pass
            else:
                raise AssertionError(bad)
        assert len(archive.archive([])['rows'])==1
        print('PASS SQLite 金额复核、重复提交、字段校验、冲突回滚及重新连接回读')
if __name__=='__main__':
    run()

