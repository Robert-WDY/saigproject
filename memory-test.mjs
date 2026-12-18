import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const code=['facts','route','memory'].map(n=>fs.readFileSync('docs/'+n+'.js','utf8')).join('\n')
const f=vm.runInNewContext(code+'\n;({recall,sensitiveText,answerPublic})')
const history=[]
for(const q of ['周末早餐到几点？','Who built this house?','行李能寄存不？']){
 const data=await f.answerPublic(q,[],'zh',null,true)
 history.push({q,data,anchor:'guest-'+(history.length+1)})
}
const cases=[
 ['我刚才问过什么问题',[3]],['刚刚我问的啥来着',[3]],['我问了些啥',[1,2,3]],['上个问题是啥',[3]],
 ['第二个问题是什么',[2]],['刚才我都问了啥？',[1,2,3]],['把前面几个问题列出来',[1,2,3]],['之前问的第一件事是什么',[1]],
 ['What did I ask you just now?',[3]],['What was my first question?',[1]],['Can you recap my questions?',[1,2,3]],
 ['what did i ask before that?',[2]],['What were my last two questions?',[2,3]],['上上个问题呢？',[2]],
 ['我刚才问过早餐吗？',[1]],['Did I ask about luggage?',[3]],['我之前一共提了几个问题？',[1,2,3]],
 ['上一个问题你怎么回答的',[3]],['Repeat your previous answer',[3]],['第二个问题你怎么回答的？',[2]],
 ['我刚才是不是问了什么',[3]],['你还记得我刚才的问题吗',[3]],['我上句话说的什么',[3]],['前两个问题',[1,2]],
 ['can you remind me what we talked about?',[1,2,3]],['你还记得我问的第一个问题吗？',[1]],
 ['刚才聊了些啥',[1,2,3]],['之前我都说过什么',[1,2,3]],['那我上一个问的是啥来着？',[3]],
 ['我刚刚问了几个问题',[1,2,3]],['what was the last thing I asked you?',[3]],['what did I say?',[3]]
]
let failed=0
for(const [q,expect] of cases){
 const data=f.recall(q,history,'zh')
 const text=data?.parts.map(p=>p.zh).join('\n')||''
 const got=history.flatMap((h,i)=>text.includes(h.q)?[i+1]:[])
 if(String(got)!==String(expect)){console.log('miss',q,expect,got);failed++}
}
for(const q of ['我想问一下早餐几点','请问大堂能上网吗','How did Bagong House get its name?','周末能过早不','我想问你最早几点能进房','我问你早餐几点结束','Can I ask about parking?','酒店的历史是什么？']){
 if(f.recall(q,history,'zh')){console.log('overmatch',q);failed++}
}
assert.ok(f.recall('我刚问了啥',[],'zh').parts[0].zh.includes('还没有'))
assert.ok(f.sensitiveText('护照 TEST0000000'))
console.log(cases.length,'recall cases, 8 non-recall, empty chat, privacy. Failed:',failed)
assert.equal(failed,0)
