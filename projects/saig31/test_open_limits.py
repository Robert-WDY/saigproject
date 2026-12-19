"""Offline contract tests. No model or publisher calls."""
import sys,asyncio
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
import open_agent as agent

async def run():
    original=agent.candidates,agent.read,agent.model_json
    async def hit(client,k,q):return [(f'{k}/{q}/{i}',None) for i in range(2)]
    async def read(client,k,q,url,*a):return dict(kind=k,query=q,url=url,title=q,parts=['正文一段'])
    async def judge(*a):
        return dict(keep=keep,enough=early,search=dict(case='office',guide='任务',paper='resource schedule'))
    try:
        agent.candidates,agent.read,agent.model_json=hit,read,judge
        args=(None,None,None,{'T1':'错排'},dict(focus='排班冲突',fact='T1',goal='排班',search=dict(case='calendar',guide='预约',paper='employee')))
        keep=['D1.1','D3.1']
        early=True
        a,_=await agent.retrieve(*args)
        assert len(a['log'])==3 and a['attempted']==6 and '提前停止' in a['reason']
        early=False
        a,_=await agent.retrieve(*args)
        assert len(a['log'])==6 and a['attempted']==12 and '上限' in a['reason']
        for keep in [['D1.1','D1.1'],['D20.2']]:
            try:await agent.retrieve(*args)
            except agent.Insufficient as e:assert e.state['kept']<2
            else:raise AssertionError('insufficient evidence')
        assert not agent.public_query('case','12345','')
        assert not agent.public_query('guide','甲乙公司','')
        assert not agent.public_query('method','https://example.org','')
        try:agent.facts(dict(turns=['一']*10))
        except ValueError:pass
        else:raise AssertionError('round limit')
        print('offline OK · early stop / hard limits / duplicate + missing evidence / public query / turn limits')
    finally:agent.candidates,agent.read,agent.model_json=original
if __name__=='__main__':asyncio.run(run())
