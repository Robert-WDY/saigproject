"""Regenerate the public bilingual fact index using only Python's standard library."""
import json
from pathlib import Path
from knowledge import FACTS, SOURCES

dest = Path(__file__).parent/'docs'
sources = {k:[z,e,url.removeprefix('/')] for k,(z,e,url) in SOURCES.items()}
facts = {k:dict(id=k,zh=v.zh,en=v.en,pattern=v.pattern,refs=[sources[i] for i in v.refs]) for k,v in FACTS.items()}
(dest/'facts.js').write_text('const facts = '+json.dumps(facts,ensure_ascii=False,indent=2)+';\n',encoding='utf8')
