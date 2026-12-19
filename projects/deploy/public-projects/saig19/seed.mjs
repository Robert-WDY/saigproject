// Generate merchant drafts only for the fixed, synthetic examples. Never import labels.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {valid,parse,ask} from './model.mjs'
const key=readFileSync('/etc/public-projects/saig19.key','utf8').trim()
const seed=existsSync('drafts.json')?JSON.parse(readFileSync('drafts.json','utf8')):{}
for(const [s,d] of Object.entries(seed))if(!parse(({good:'好',mid:'中',bad:'差'})[d.kind]+'|'+d.reply,s))delete seed[s]
writeFileSync('drafts.json',JSON.stringify(seed))
const input=JSON.parse(readFileSync('samples.json','utf8')).filter(t=>valid(t)&&!seed[t]&&!/吃出|异物|变质|头发|臭味|拉肚子/.test(t))
for(let n=0;n<input.length;n+=10){
 const batch=input.slice(n,n+10)
 const start=Date.now()
 try{
  const lines=await ask(key,batch,'seed')
  if(lines.length!==batch.length)throw Error('count '+lines.length)
  for(const [i,line] of lines.entries()){
    const result=parse(line,batch[i])
    if(result)seed[batch[i]]=result
  }
  writeFileSync('drafts.json',JSON.stringify(seed))
  console.log('OK',batch.length,'total',Object.keys(seed).length,Date.now()-start)
 }catch(e){console.log('skip',e.message);if(e.message.includes('429'))break}
 if(n+10<input.length)await new Promise(r=>setTimeout(r,4000))
}
