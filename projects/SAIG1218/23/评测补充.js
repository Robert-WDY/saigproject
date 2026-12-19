async()=>{let data=['巴公哪年拆除','西门子洋行开业时间','巴公房子传说','美领馆设计者','武汉剧院票价','盐业银行的房价'];let r=data.map(name=>({name,ok:core.answer(name)[0].startsWith('暂无确切资料')}))
let [a,x]=core.answer('巴公有什么故事');r.push({name:'巴公讲解及公布年份',ok:a.includes('1993年')&&a.includes('2021年')})
r.push({name:'追问地址和引用',ok:core.answer('那它在哪',x)[0]==='巴公房子，名录年代为 1910 年。登记地址为鄱阳街、洞庭街、兰陵路三街围合处。属于省级文物保护单位，公布年份为 2021 年。'})
go(2);r.push({name:'10处来源链接和条目',ok:document.querySelectorAll('#screen a[href*="t20231215_2320835"]').length===10});return r}
