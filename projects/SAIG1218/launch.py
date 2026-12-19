import os,runpy,sys
from pathlib import Path
import openpyxl
keys=[row[6] for row in openpyxl.load_workbook('D:/微信聊天存储/xwechat_files/wxid_0b53cqkajevj22_3d8b/msg/attach/315a2293d6cf13166965a44342e94ca9/2026-12/Rec/774c04f0e6eac11d/F/0/SAIG-2026-API-Keys.xlsx',read_only=True,data_only=True).worksheets[0].values if len(row)>6 and str(row[2]).strip()=='吴铎逸' and row[6]]
assert len(keys)==1
key=str(keys[0]).strip()

os.environ['SAIG_API_KEY']=key
sys.argv=sys.argv[1:]
runpy.run_path(str(Path(__file__).parent/(sys.argv[0]+'.py')),run_name='__main__')
