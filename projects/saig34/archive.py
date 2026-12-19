"""本机结算归档。只接收计时字段，不保存姓名、语音或培训内容。"""
from pathlib import Path
import sqlite3
from contextlib import closing

DATABASE = Path.home() / '.yixi34' / 'ledger.sqlite3'
SCHEMA = """
CREATE TABLE IF NOT EXISTS settlements (
    employee INTEGER NOT NULL, opened INTEGER NOT NULL,
    week INTEGER NOT NULL, day INTEGER NOT NULL,
    shift INTEGER NOT NULL, robot INTEGER NOT NULL,
    practice INTEGER NOT NULL, duration_ms INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL,
    PRIMARY KEY(employee, opened)
)
"""

def checked(row):
    limits = {'id':(0,999999),'opened':(1,10**13),'week':(1,10**13),
              'd':(0,6),'t':(0,3),'bot':(1,2),'practice':(0,1),
              'ms':(0,10800000),'fee':(0,10800)}
    if not isinstance(row,dict) or set(row)!=set(limits):
        raise ValueError('字段错误')
    for field,(minimum,maximum) in limits.items():
        if type(row[field]) is not int or not minimum <= row[field] <= maximum:
            raise ValueError('数值越界')
    if row['fee'] != (row['ms'] + 500) // 1000:
        raise ValueError('结算金额不符')
    return tuple(row[k] for k in limits)

def archive(rows):
    if not isinstance(rows,list) or len(rows)>1000:
        raise ValueError('批次超限')
    records = [checked(r) for r in rows]
    DATABASE.parent.mkdir(exist_ok=True)
    with closing(sqlite3.connect(DATABASE)) as db, db:
        db.execute(SCHEMA)
        for item in records:
            old = db.execute('SELECT * FROM settlements WHERE employee=? AND opened=?',
                             item[:2]).fetchone()
            if old and old != item:
                raise ValueError('已存在不同版本的记录')
            if not old:
                db.execute('INSERT INTO settlements VALUES (?,?,?,?,?,?,?,?,?)',item)
        added = db.total_changes
        db.row_factory = sqlite3.Row
        data = db.execute('SELECT * FROM settlements ORDER BY opened DESC')
        return {'added':added, 'rows':[dict(r) for r in data]}

