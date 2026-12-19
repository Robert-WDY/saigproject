function watchKitchen(){
  let events,live=false,last=0,queued=false
  async function checkOrders(){
    if(loading){queued=true;return}
    queued=false
    last=Date.now()
    await refresh()
    if(queued)checkOrders()
  }
  function reconnect(){
    events?.close()
    live=false
    if(navigator.onLine && window.EventSource){
      events=new EventSource('/api/ticket-stream')
      events.onmessage=()=>{live=true;checkOrders()}
      events.onerror=()=>{live=false}
    }
    checkOrders()
  }
  window.addEventListener('online',reconnect)
  window.addEventListener('offline',()=>{
    events?.close()
    live=false
    $('online').textContent='网络中断，恢复后自动补收订单'
  })
  window.addEventListener('pagehide',()=>events?.close())
  window.addEventListener('pageshow',e=>{if(e.persisted)reconnect()})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkOrders()})
  reconnect()
  setInterval(()=>{
    if(!navigator.onLine)return
    if(events?.readyState===EventSource.CLOSED && Date.now()-last>=8000)reconnect()
    else if(Date.now()-last >= (live?8000:1000))checkOrders()
  },1000)
}
watchKitchen()
