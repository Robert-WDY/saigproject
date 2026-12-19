from pathlib import Path
s=Path('frozen/pre-composition.html').read_text('utf8')
s=s.replace("function analyze(text){\n const clean=text.normalize('NFKC').replace(/\\s/g,'')",r"""// 按标点和转折分句。否定、比较只在当前分句里生效，避免覆盖后句的明确投诉。
function polarity(s){
 return s.replace(/(?:说不上|谈不上|算不上|不算|看不出有多)(?:特别|多么|很)?(?:失望|满意|喜欢|讨厌|好吃|难吃|惊艳|好|坏|快)/g,'一般')
 .replace(/(?:没(?:有)?|并无)(?:发现|出现|发生|遇到|看到|吃到|闻到)?(?:之前|上次)?(?:那种|那样的)?(?:异味|异物|怪味|头发|虫子|破损|洒漏|漏装|少送|迟到|漏送|坨成一团)(?:的问题|的情况)?/g,'不错')
 .replace(/(?:不|没)(?:怎么|太|大|特别|算)?(?:喜欢|满意|合口味|好吃|好喝|新鲜|干净)/g,m=>/不干净|不新鲜/.test(m)?m:/太|特别|怎么/.test(m)?'一般':'不满意')
 .replace(/(?:才怪|个鬼|个锤子|就怪了|是假的|也敢卖|也叫好吃)/g,'差评')
 .replace(/(?:还不如|不如|不及|比不上)(?:以前|过去|上次|原来|之前|别家|隔壁|自己|其他)|差(?:得)?(?:太多|远了)|越来越(?:难吃|差|少|慢|贵)/g,'差评')
 .replace(/(?:比|相比|比起来).{0,6}?(?:更|还|好多)(?:香|快|好|脆|足|多|棒|新鲜|合适)/g,'不错')
 .replace(/(?:漏|洒|撒)(?:到|在|得|了)?(?:整|一|满)?(?:袋子|袋|包)/g,'洒了')
 .replace(/(?:酱汁|汤|酱|汁).{0,4}(?:全|都)(?:在|到|跑到|进了)(?:袋|包)/g,'漏了')
 .replace(/(?:筷子|蛋|饮料|餐具).{0,4}忘(?:了)?(?:给|放|装|送|带)/g,'少送')
 .replace(/(?:只够|就|只有|才)(?:一|两|三|几|[123])口/g,'太少')
 .replace(/(?:吃出|吃到|发现|有)(?:一根|一条|一只|一片)?(?:毛|毛发|碎片|铁片|塑料)/g,'异物')
}
function analyze(text){
 const clean=text.normalize('NFKC').replace(/\s/g,'').split(/([。，,；;!?！？]|但是|可是|不过|然而|结果|却)/).map(polarity).join('')""")
s=s.replace("const hit=issues.filter(t=>t[1].test(normalized));","const clauses=normalized.split(/[。，,；;!?！？]|但是|可是|不过|然而/);\n const hit=issues.filter(t=>clauses.some(c=>t[1].test(c)));")
s=s.replace("const good=!mild.test(clean)&&positive.test(clean);", """const good=!clauses.some(c=>mild.test(c))&&clauses.some(c=>positive.test(c));""")
s=s.replace("if(first[0]==='包装撒漏'","if(first?.[0]==='包装撒漏'")
s=s.replace("if(second && first!==issues[0]", "if(second && first!==issues[0]")
Path('index.html').write_text(s,'utf8')
