const $ = s => document.querySelector(s)
const params = new URLSearchParams(location.search)
const content = $('#content')
const query = (params.get('q') || params.get('stop') || '').trim()
const saved = new Set(JSON.parse(localStorage.busboard || '[]'))
const fmt = new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const normalize = s => s.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g,'$1').replace(/avenue\b/g,'av').replace(/street\b/g,'st').replace(/[^a-z0-9]+/g,' ').trim()
const link = (q,text=q) => '<a href="/m/index?q='+encodeURIComponent(q)+'">'+esc(text)+'</a>'
const routes = rs => rs.map(r=>'<strong>'+link(r)+'</strong>').join(' &nbsp; ')
const header = s => '<div class="stopHeader"><div class="stopHeaderText">'+link(s[0],s[1].replaceAll(' & ','+'))+'</div></div>'
const home = '<a href="/m/index">Home</a>'
const bar = '<div id="nearby-button-bar">'+['stops','routes'].map(t=>'<button id="nearby-'+t+'-button" data-type="'+t+'"><span id="nearby-'+t+'-button-icon"><strong class="nearby-text">Nearby '+(t==='stops'?'Stops':'Routes')+'</strong></span></button>').join('')+'</div>'
let stops=[]
function setupRefresh(update, target){
  target.insertAdjacentHTML('beforebegin','<div class="refreshBar"><button id="refresh" type="button">↻ Refresh</button><span id="countdown"></span></div>')
  const button=$('#refresh'), countdown=$('#countdown')
  let next=0
  async function run(){
    if(button.disabled)return
    button.disabled=true
    countdown.textContent='Updating…'
    try{await update()}
    finally{
      next=Date.now()+30000
      button.disabled=false
      tick()
    }
  }
  function tick(){
    if(document.hidden||button.disabled)return
    const left=Math.ceil((next-Date.now())/1000)
    if(left<=0)run()
    else countdown.textContent='Auto-refresh in '+left+'s'
  }
  button.onclick=run
  setInterval(tick,1000)
  document.onvisibilitychange=()=>{if(!document.hidden)run()}
  run()
}
function bindNearby(){
  document.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{
    const type=b.dataset.type
    const error=()=>{content.innerHTML='<p>Location unavailable. Allow location access over HTTPS or search by street or stop ID.</p>'+home}
    content.textContent='Finding nearby '+type+'…'
    if(!navigator.geolocation)return error()
    navigator.geolocation.getCurrentPosition(p=>near(p.coords.latitude,p.coords.longitude,type),error,{timeout:10000})
  })
}
function near(lat,lon,type){
  for(const s of stops)s.distance=69*Math.hypot(s[2]-lat,(s[3]-lon)*Math.cos(lat*Math.PI/180))
  const close=stops.filter(s=>s.distance<.5).sort((a,b)=>a.distance-b.distance)
  if(type==='routes'&&close.length){
    content.innerHTML='<h3>Nearby Routes:</h3><p>'+routes([...new Set(close.flatMap(s=>s[4]))].sort())+'</p>'
  }else {
    list('Nearby Stops:',close)
    const panels=[...content.querySelectorAll('.stop')].slice(0,5)
    const update=async()=>{
      for(const [i,panel] of panels.entries()){
        if(!panel.isConnected)return
        try{
          const {rows,live}=await (await fetch('/board/'+close[i][0])).json()
          const preview=panel.querySelector('.preview')||panel.appendChild(document.createElement('p'))
          preview.className='preview directionAtStop'
          preview.innerHTML=rows.length?'<strong>'+(live?'Live':'Scheduled')+'</strong> · '+rows.slice(0,2).map(([t,r,d])=>link(r)+' '+esc(d)+' '+fmt.format(t*1000)).join('<br>'):'No departures available'
        }catch{panel.querySelector('.preview')?.remove()}
      }
    }
    if(panels.length)setupRefresh(update,panels[0])
  }
}
function list(title,items){
  content.innerHTML='<h3>'+esc(title)+'</h3>'
  if(!items.length){content.innerHTML+='<p>No stops found.</p>'+home;return}
  let offset=0
  function more(){
    const batch=items.slice(offset,offset+30)
    content.insertAdjacentHTML('beforeend',batch.map(s=>'<div class="stop">'+header(s)+'<p class="directionAtStop">'+routes(s[4])+'</p><small>Stop #'+s[0]+(s.distance===undefined?'':' · '+s.distance.toFixed(2)+' mi')+'</small></div>').join(''))
    offset+=batch.length
    if(offset<items.length){
      const next=document.createElement('button')
      next.textContent='More stops'
      next.onclick=()=>{next.remove();more()}
      content.append(next)
    }
  }
  more()
}
function detail(s){
  const id=s[0]
  content.innerHTML='<h3>Bus Stop:</h3><div class="stop">'+header(s)+'<small>Stop #'+id+'</small><div id="times" aria-live="polite">Loading…</div></div><p class="actions"><button class="plain" id="save"></button> | '+home+'</p>'
  const star=()=>$('#save').textContent=saved.has(id)?'Remove from Saved Stops':'Save Stop'
  star()
  $('#save').onclick=()=>{
    if(saved.has(id))saved.delete(id);else saved.add(id)
    localStorage.busboard=JSON.stringify([...saved]);star()
  }
  async function refresh(){
    try{
      const {rows,live,reason,asOf}=await (await fetch('/board/'+id)).json()
      const groups=new Map()
      for(const [t,r,d,bus] of rows){
        const key=r+' '+d
        if(!groups.has(key))groups.set(key,{r,d,times:[]})
        groups.get(key).times.push([t,bus])
      }
      let html='<p class="stopResultGroupHeader">'+(live?'Buses en-route · Live WMATA predictions:':'Scheduled departures:')+'</p>'
      for(const {r,d,times} of groups.values()){
        html+='<div class="directionAtStop"><strong>'+link(r)+'</strong> to '+esc(d)+'<ol class="'+(live?'arrivalsAtStop':'arrivalsAtStopSchedule')+'">'
        for(const [t,bus] of times.slice(0,3)){
          const min=Math.max(0,Math.round((t*1000-Date.now())/60000))
          html+='<li>'+(min?min+' min':'Due')+' ('+fmt.format(t*1000)+')'+(bus?' · Bus '+esc(bus):'')+'</li>'
        }
        html+='</ol></div>'
      }
      if(!groups.size)html+='<p class="stopResultGroupHeader muted">No scheduled service at this time for:</p><p>'+routes(s[4])+'</p>'
      $('#times').innerHTML=html+'<small>'+(live?'Live WMATA predictions':esc(reason)+' · Scheduled only')+' · Updated '+fmt.format(asOf?asOf*1000:Date.now())+' ET</small>'
    }catch{$('#times').textContent='Unable to load departures. Please refresh.'}
  }
  setupRefresh(refresh,$('#times'))
}
async function start(){
  if(location.pathname==='/archive'){
    content.replaceChildren($('#snapshot').content.cloneNode(true))
    $('#credit').insertAdjacentHTML('afterbegin','May 27, 2024 archive · Historical results only<br>')
    return
  }
  if(location.pathname.includes('/Help/')){
    content.innerHTML='<h3>Help</h3><p>Enter a seven-digit stop number, street intersection or route and press Find. Select a stop for departures. Nearby uses your device location. Saved stops stay in this browser.</p><p>Times are Eastern. Scheduled times do not account for delays. Live predictions require a WMATA subscription key on the server.</p><p><a href="/archive">View the May 2024 example</a></p>'+home
    return
  }
  $('#bustimesearch').value=query
  content.textContent='Loading…'
  stops=await (await fetch('/stops')).json()
  const point=params.get('l')?.split(',').map(Number)
  if(!query&&point?.length===2&&point.every(Number.isFinite))return near(...point,params.get('t'))
  if(!query){
    content.innerHTML=bar+'<h3>Search by:</h3><ul class="examples"><li>Bus stop code: '+link('1001185')+'</li><li>Bus route: '+link('D10')+'</li><li>Intersection: '+link('Edmonston Rd+Decatur St')+'</li></ul>'
    if(saved.size)content.insertAdjacentHTML('beforeend','<h3>Saved Stops:</h3>'+stops.filter(s=>saved.has(s[0])).map(header).join(''))
    content.insertAdjacentHTML('afterbegin','<div class="refreshBar"><button id="refresh" type="button">↻ Refresh</button></div>')
    $('#refresh').onclick=()=>location.reload()
    bindNearby()
    return
  }
  if(query.toUpperCase()==='T14'&&!stops.some(s=>s[4].includes('T14'))){
    content.innerHTML='<p>T14 is in the 2024 archive. Current service at '+link('Edmonston Rd+Decatur St')+' is listed under '+link('P42')+'.</p>'
    return
  }
  const stop=stops.find(s=>s[0]===query.replace(/^1_/,''))
  if(stop)return detail(stop)
  const route=query.toUpperCase()
  const matches=stops.filter(s=>s[4].includes(route))
  if(matches.length)return list('Stops on Route '+route+':',matches)
  const words=normalize(query).split(' ').filter(Boolean)
  list('Bus Stops:',words.length?stops.filter(s=>words.every(w=>normalize(s[0]+' '+s[1]).includes(w))):[])
}
start().catch(()=>content.innerHTML='<p>Unable to load stops. Please reload.</p>')
