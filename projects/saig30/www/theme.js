/* Apply the saved palette before first paint, including on the guide pages. */
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)')
  const choices = {auto:'跟随系统',light:'白色',dark:'黑色',color:'原彩'}
  const key = 'lane30:appearance'
  let choice = 'auto'
  try { choice = localStorage.getItem(key) || choice } catch {}
  function apply() {
    if (!Object.hasOwn(choices, choice)) choice='auto'
    const palette = choice === 'auto' ? (system.matches ? 'dark' : 'light') : choice
    document.documentElement.dataset.theme = palette
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
      {dark:'#101010',light:'#fff',color:'#faf7ef'}[palette])
    const el = document.querySelector('#theme')
    if (el) {
      el.value=choice
      el.parentElement.title='外观 · '+choices[choice]
    }
  }
  apply()
  system.addEventListener('change',apply)
  addEventListener('pageshow',()=>{
    try { choice = localStorage.getItem(key) || 'auto' } catch {}
    apply()
  })
  addEventListener('storage',e=>{if(e.key===key){choice=e.newValue||'auto';apply()}})
  addEventListener('DOMContentLoaded',()=>{
    const slot = document.querySelector('nav')
    slot.insertAdjacentHTML('beforeend','<label class="theme"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="currentColor" d="M12 3a9 9 0 0 1 0 18Z"/></svg><select aria-label="外观模式" id="theme">'+
      Object.entries(choices).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>')
    apply()
    document.querySelector('#theme').onchange=e=>{
      choice=e.target.value
      try { localStorage.setItem(key,choice) } catch {}
      apply()
    }
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{})
  })
})()
