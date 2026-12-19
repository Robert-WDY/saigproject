const assert=require('node:assert/strict')
const {parseSpeech,prep}=require('../web/logic')
for(const [text,expected] of [
 ['午饭进货采购了五斤猪肉，每斤二十元',['buy','猪肉',5,'斤',10000]],
 ['午市收款四百元',['sale','收款',1,'笔',40000]],
 ['晚饭卖出十二碗面，一碗九块',['sale','面',12,'碗',10800]],
 ['晚市进货买了三袋面粉，一袋二十元',['buy','面粉',3,'袋',6000]]
])assert.deepEqual(parseSpeech(text).map(r=>Object.values(r)),[expected],text)
for(const text of ['明天采购五斤面','没有卖出一碗面','今日收入-20元','收款20.5角','昨天进货九十元','退货买了三斤黄瓜'])assert.deepEqual(parseSpeech(text),[],text)
assert.equal(prep([{name:'收款',kind:'sale',qty:1,unit:'笔',cents:1110,date:'2026-12-18'}],'2026-12-18','晴天').count,0)
console.log('4 new transaction cases, 6 reject cases, no invented inventory OK')
assert.deepEqual(parseSpeech('采购花生油用了九十九元'),[{kind:'buy',name:'花生油',qty:1,unit:'笔',cents:9900}])
