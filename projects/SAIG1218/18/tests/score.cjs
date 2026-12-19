const fs=require('fs'), crypto=require('crypto'), name=process.argv[2]||'blind'
for (const source of ['frozen','frozen/pre-holdout','frozen/pre-verify','web']){
 const file='../'+source+'/logic.js'
 const {parseSpeech}=require(file)
 const rows=require('./'+name+'-asr.json').map(o=>{
  const pass=r=>r.length===1 && r[0].kind===o.kind && r[0].cents===o.cents
  const text=parseSpeech(o.sentence),voice=parseSpeech(o.words)
  return {...o,text,voice,textOK:pass(text),voiceOK:pass(voice)}
 })
 console.log(source,name,'text',rows.filter(x=>x.textOK).length,'voice',rows.filter(x=>x.voiceOK).length,'of',rows.length)
 rows.forEach(x=>console.log(x.words,JSON.stringify(x.voice),x.voiceOK?'OK':'fail'))
 const hash=crypto.createHash('sha256').update(fs.readFileSync(require.resolve(file))).digest('hex')
 fs.writeFileSync('tests/'+name+'-'+source.replace('/','-')+'.json',JSON.stringify({hash,rows},null,2))
}


