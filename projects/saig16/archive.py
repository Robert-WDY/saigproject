# Adapted from agent-memory/context_core.py. Source archive and quote checks only.
"""Portable short-term source archive. No QQ, global settings or provider SDK imports.

Scope is supplied by the adapter (owner/project/session). Original sources remain
authoritative; extractive summaries are only navigation aids.
"""
import hashlib
import json
import re
import time


POLICY='ctx-v2-spans'
FULL_CONTEXT_LIMIT=14000

class EventWasForgotten(ValueError):
    """A replayed event was explicitly forgotten; do not resurrect it silently."""

def original_quote(text,quote):
    """Restore formatting only; never accept changed words, punctuation or numbers."""
    if quote in text:return quote
    positions=[i for i,ch in enumerate(text) if not ch.isspace()]
    needle=''.join(ch for ch in quote if not ch.isspace())
    if not needle:raise ValueError('InvalidCompressionEvidence')
    start=''.join(text[i] for i in positions).find(needle)
    if start<0:raise ValueError('InvalidCompressionEvidence')
    return text[positions[start]:positions[start+len(needle)-1]+1]

def quote_spans(text):
    spans=[];current=''
    for part in re.findall(r'[^。！？\n]+[。！？\n]*|[。！？\n]+',text):
        if current and len(current)+len(part)>600:spans.append(current);current=''
        while len(part)>600:spans.append(part[:600]);part=part[600:]
        current+=part
    if current:spans.append(current)
    return spans

class ContextCore:
    def __init__(self,db,scope):
        self.db,self.scope=db,scope
        in_tx = bool(db.in_transaction)
        for stmt in (
            "CREATE TABLE IF NOT EXISTS ctx_sources(id INTEGER PRIMARY KEY,scope TEXT,event_key TEXT,role TEXT,text TEXT,parts TEXT,occurred REAL,created REAL,hash TEXT,status TEXT DEFAULT 'active',UNIQUE(scope,event_key))",
            "CREATE TABLE IF NOT EXISTS ctx_assets(id INTEGER PRIMARY KEY,scope TEXT,source_id INTEGER,part INTEGER,ordinal INTEGER,sha TEXT,path TEXT,observation TEXT,model TEXT,status TEXT DEFAULT 'pending',UNIQUE(source_id,part),UNIQUE(scope,ordinal))",
            "CREATE TABLE IF NOT EXISTS ctx_summaries(id INTEGER PRIMARY KEY,scope TEXT,covered_ids TEXT,source_digest TEXT,items TEXT,policy TEXT,created REAL,status TEXT DEFAULT 'active')",
            "CREATE TABLE IF NOT EXISTS ctx_links(id INTEGER PRIMARY KEY,scope TEXT,source_id INTEGER,target_id INTEGER,relation TEXT,label TEXT,quote TEXT,UNIQUE(scope,source_id,target_id,relation,label))",
            "CREATE TABLE IF NOT EXISTS ctx_traces(id INTEGER PRIMARY KEY,scope TEXT,query TEXT,source_ids TEXT,summary_ids TEXT,created REAL)",
            "CREATE TABLE IF NOT EXISTS ctx_redactions(id INTEGER PRIMARY KEY,scope TEXT,source_id INTEGER,quote TEXT,hash TEXT,created REAL,UNIQUE(scope,source_id,quote))",
        ):
            db.execute(stmt)
        existing_cols = {r[1] for r in db.execute('PRAGMA table_info(ctx_assets)')}
        for name in ('policy','mode'):
            if name not in existing_cols:
                db.execute('ALTER TABLE ctx_assets ADD COLUMN '+name+' TEXT')
        if not in_tx:
            db.commit()
    def add(self,key,role,text,parts=None,occurred=None,allow_resurrect=False):
        parts=parts or []
        serialized=json.dumps(parts,ensure_ascii=False,sort_keys=True)
        digest=hashlib.sha256((text+'\0'+serialized).encode()).hexdigest()
        old=self.db.execute('SELECT id,hash,role,status FROM ctx_sources WHERE scope=? AND event_key=?',(self.scope,key)).fetchone()
        if old:
            if old['hash']!=digest or old['role']!=role:raise ValueError('EventIdentityConflict')
            if old['status']=='active':return old['id']
            if not allow_resurrect:raise EventWasForgotten('EventWasForgotten')
            self.db.execute("UPDATE ctx_sources SET text=?,parts=?,occurred=?,hash=?,status='active' WHERE id=?",(text,serialized,occurred if occurred is not None else time.time(),digest,old['id']))
            self.db.commit();return old['id']
        cur=self.db.execute('INSERT INTO ctx_sources(scope,event_key,role,text,parts,occurred,created,hash) VALUES (?,?,?,?,?,?,?,?)',(self.scope,key,role,text,serialized,occurred if occurred is not None else time.time(),time.time(),digest))
        sid=cur.lastrowid;self.db.commit();return sid
    def sources(self):
        return [dict(r) for r in self.db.execute("SELECT * FROM ctx_sources WHERE scope=? AND status='active' ORDER BY occurred,id",(self.scope,))]
    def source(self,sid):
        r=self.db.execute("SELECT * FROM ctx_sources WHERE id=? AND scope=? AND status='active'",(sid,self.scope)).fetchone()
        return dict(r) if r else None
    def redaction_rows(self,sid=None,scope=None):
        scope=scope or self.scope
        if sid is None:
            return [dict(r) for r in self.db.execute('SELECT * FROM ctx_redactions WHERE scope=? ORDER BY id',(scope,))]
        return [dict(r) for r in self.db.execute('SELECT * FROM ctx_redactions WHERE scope=? AND source_id=? ORDER BY id',(scope,sid))]
    def display_text(self,row):
        """Text safe to show a model: forgotten spans are replaced, not silently retained."""
        text=row.get('text') or ''
        for r in self.redaction_rows(row.get('id'),row.get('scope')):
            if r['quote'] and r['quote'] in text:text=text.replace(r['quote'],'[已遗忘]')
        return text
    def quote_visible(self,sid,quote):
        row=self.db.execute("SELECT * FROM ctx_sources WHERE id=? AND scope=? AND status='active'",(sid,self.scope)).fetchone()
        return bool(row and quote and quote in self.display_text(dict(row)))
