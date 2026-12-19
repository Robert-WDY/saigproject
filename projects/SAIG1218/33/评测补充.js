async()=>{let r=[],t=(name,ok)=>r.push({name,ok})
for(let s of ['甲','乙','丙']){$('response').value=s;next()}
t('严格文意',letter==='写给 '+year+' 年的我：\n\n甲\n\n乙\n\n丙\n\n'+stamp.toLocaleDateString('zh-CN')+' 的我')
go(4);$('pw').value=$('pw2').value='strong-test-value';$('consent').checked=true
let pending=seal();$('pw').value=$('pw2').value='different-passphrase';await pending;t('变更口令不保存',!sealed)
sealed=true;sealedPage='encrypted';let old=window.fetch;window.fetch=async()=>new Response('wrong',{headers:{'Content-Type':'text/html'}})
t('模拟错误页面拦截',!await confirmPage('https://example.org/'));window.fetch=async()=>new Response('encrypted',{headers:{'Content-Type':'text/html'}})
t('模拟相同文件通过',await confirmPage('https://example.org/'));sealed=false;t('未封存不能写',!await confirmPage('https://example.org/'));window.fetch=old;return r}
