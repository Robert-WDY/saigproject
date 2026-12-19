for(const button of document.querySelectorAll('.line button')){
 button.onclick=async()=>{
  const target=button.parentNode.querySelector('span span')
  try{
   await navigator.clipboard.writeText(target.textContent)
   button.textContent='已复制'
  }catch{
   const range=document.createRange()
   range.selectNodeContents(target)
   const s=window.getSelection()
   s.removeAllRanges()
   s.addRange(range)
   button.textContent='请长按'
  }
  setTimeout(()=>button.textContent='复制',2200)
 }
}

