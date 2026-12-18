import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const source=['facts','route'].map(f=>fs.readFileSync('docs/'+f+'.js','utf8')).join('\n')
const answer=vm.runInNewContext(source+'\nanswerPublic')
const cases=JSON.parse(fs.readFileSync('cases.json','utf8'))
let pass=0
for(const {q,ids,prev,lang} of cases){
 if(ids[0]==='privacy')continue // browser check runs before matching
 const data=await answer(q,prev,'zh',null,true)
 assert.ok(data.parts.every(p=>p.zh&&p.en&&p.refs.length&&p.refs.every(r=>/^(https:|guide\.html)/.test(r[2]))))
 const actual=data.parts.map(p=>p.id).sort().join()
 if(actual!==ids.sort().join()||lang!==data.lang){console.log(q,ids,actual,lang,data.lang);continue}
 pass++
}
console.log('Browser fallback:',pass,'/',cases.length-1)
assert.equal(pass,cases.length-1)
