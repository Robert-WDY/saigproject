// The starter contains an encrypted empty book only. Always prefer a locally saved book.
async function openBook(key,id,obj){
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(obj.iv),additionalData:enc.encode(id)},key,un64(obj.data));
 return JSON.parse(new TextDecoder().decode(plain))
}
async function login(create){
 const name=$('#username').value.trim(),password=$('#password').value;
 if(!name||password.trim().length<8)return error('请填写账户名和至少 8 位口令');
 if(create&&$('#again').value!==password)return error('两次口令不一致');
 const id='tao18.'+b64(await crypto.subtle.digest('SHA-256',enc.encode(name)));
 const last=localStorage.getItem(id);
 if(create&&last)return error('账户名已存在');
 if(!create&&!last&&id!==starter.id)return error('当前浏览器中找不到此账户');
 const obj=last?JSON.parse(last):starter;
 const salt=last?un64(obj.salt):random(16);
 let book={rows:[],config:freshConfig()},key;
 if(!create)try{
   key=await derive(password,un64(obj.salt));
   book=await openBook(key,id,obj)
 }catch{return error('口令不正确或本地账本已损坏')}
 // Give every newly provisioned local copy a unique salt and encryption key.
 if(!last)key=await derive(password,salt);
 const a={id,name,salt,key,last};
 if(!last)await persist(a,book.rows,book.config||freshConfig());
 switchBook(a,book.rows,book.config)
}
async function refreshLocalBook(){
 const a=account;
 if(!a||busy||dialog.open||page===3&&changedStock)return;
 const last=localStorage.getItem(a.id);
 if(!last||a.last===last)return;
 try{
   const book=await openBook(a.key,a.id,JSON.parse(last));
   if(a!==account||localStorage.getItem(a.id)!==last||busy||dialog.open||page===3&&changedStock)return;
   const prev=stockPlan();
   rows=book.rows;loadConfig(book.config||freshConfig());a.last=last;
   recordChange(prev);render()
 }catch{if(account===a)notice('账本已有更新，请重新解锁')}
}
window.addEventListener('storage',e=>{if(account&&e.key===account.id)refreshLocalBook()});
window.addEventListener('focus',refreshLocalBook);
dialog.addEventListener('close',()=>setTimeout(refreshLocalBook,0));
