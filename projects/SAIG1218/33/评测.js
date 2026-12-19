async()=>{let r=[],t=(name,ok,actual='')=>r.push({name,ok,actual}),start=performance.now()
for(let s of ['我叫甲','早起看雪','不要忘记家人']){$('response').value=s;next()}
t('保留原话和顺序',letter.includes('我叫甲\n\n早起看雪\n\n不要忘记家人'));go(4)
$('pw').value=$('pw2').value='random-example-14265';t('未确认禁止保存',!allowed());$('consent').checked=true;t('允许本人保存',!!allowed())
let x=await encrypt(letter,$('pw').value),out=card(x);t('明文不入文件',!out.includes('早起看雪')&&!out.includes('random-example'));t('解密往返',await unlock(x,$('pw').value)===letter)
let denied=false;try{await unlock(x,'wrong')}catch{denied=true}t('错密拒绝',denied)
t('无持久存储',!localStorage.length&&!sessionStorage.length);t('拒绝不安全地址',!valid('http://test')&&!valid('javascript:void(0)'));t('自动流程少于三分钟',performance.now()-start<180000,performance.now()-start)
return r}
