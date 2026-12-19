async()=>{let r=[];for(let m=0;m<3;m++)for(let k=0;k<3;k++){let d=diary(m,(m+1)%3,'送书','23:45',k)
let f=(x,b)=>x.startsWith(['想请','事项','扑通'][b])
r.push({name:'风格'+m+k,ok:d.log.length===4&&d.log.every((x,i)=>f(x,i%2?(m+1)%3:m))})
r.push({name:'事实'+m+k,ok:d.story.includes('送书')&&d.story.includes('23:45')&&d.story.includes(['有空','次日 00:15','没约成'][k])&&d.end===['23:45','次日 00:15','未约定'][k]})}
go(4);pic();r.push({name:'PNG输出',ok:$('pic').toDataURL().length>50000});return r}
