const $=s=>document.querySelector(s)
const icons={
 bus:'M5 18h14a1 1 0 0 0 1-1V5Q20 2 12 2T4 5v12a1 1 0 0 0 1 1Zm-1-7h16M9 5h6M7 14.5h1m8 0h1M6 18v3h2v-3m8 0v3h2v-3',
 star:'M12 2 15 8.5 22 9.5 17 14.5 18 22 12 18.5 6 22 7 14.5 2 9.5 9 8.5Z',
 near:'M21 3 3 11l8 2 2 8Z',
 pin:'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 refresh:'M21 4v6h-6m6 0a9 9 0 1 0-1 7'}
function icon(name,fill=false){return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`}
document.querySelectorAll('[data-i]').forEach(e=>e.innerHTML=icon(e.dataset.i))
const fmt=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const clock=()=> $('time').textContent=fmt.format(Date.now())
clock();setInterval(clock,1000)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
let stops=[],tab='browse',selected,version=0,limit=6,result,nearby,notice=''
const saved=new Set(JSON.parse(localStorage.busboard||'[]'))
const q=$('#q'),list=$('#list')
const featured=['1001185','1001121','1001033','1003265','1001202','1001244','1001068']
const normalize=s=>s.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g,'$1').replace(/avenue\b/g,'av').replace(/street\b/g,'st').replace(/[^a-z0-9]+/g,' ').trim()
function showList(reset=true){
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',tab===b.id))
 let words=normalize(q.value).split(' ').filter(Boolean)
 let matches=tab==='near'?nearby||[]:tab==='saved'?stops.filter(s=>saved.has(s[0])):words.length?stops:featured.map(id=>stops.find(s=>s[0]===id)).filter(Boolean)
 if(words.length)matches=matches.filter(s=>words.every(w=>s.search.includes(w)))
 let count=0
 list.innerHTML=''
 function add(){
   for(let s of matches.slice(count,count+50)){
     let [id,name,,,routes]=s
     let b=document.createElement('button')
     b.className='stop'+(selected?.[0]===id?' active':'')
     b.innerHTML=esc(name)+'<span>Stop #'+id+(tab==='near'?' · '+s.distance.toFixed(2)+' mi':'')+'</span>'+routes.map(r=>'<b>'+esc(r)+'</b>').join('')
     b.onclick=()=>choose(s,true)
     list.append(b)
   }
   count+=50
   if(count<matches.length){
     const next=document.createElement('button')
     next.textContent='More stops ↓'
     next.onclick=()=>{next.remove();add()}
     list.append(next)
   }
 }
 add()
 if(!matches.length)list.innerHTML='<div class="empty">'+(tab==='near'&&!nearby?notice:tab==='saved'&&!saved.size?'Tap the star on a stop to save it here.':'No matching stops. Try a stop number or a different street.')+'</div>'
 if(reset)list.scrollTop=0
}
function switchTab(id){
 tab=id;q.value=''
 if(tab==='near'){
   nearby=null;notice='Finding nearby stops…'
   const fail=()=>{notice='Location unavailable. Allow location access over HTTPS or search by street.';showList()}
   if(navigator.geolocation)navigator.geolocation.getCurrentPosition(({coords:c})=>{
     for(let s of stops)s.distance=69*Math.hypot(s[2]-c.latitude,(s[3]-c.longitude)*Math.cos(c.latitude*Math.PI/180))
     nearby=stops.filter(s=>s.distance<5).sort((a,b)=>a.distance-b.distance)
     if(tab==='near'){showList();if(nearby.length)choose(nearby[0])}
   },fail,{timeout:10000})
   else fail()
 }
 showList()
}
function star(){
 const active=saved.has(selected[0])
 $('#save').innerHTML=icon('star',active)
 $('#save').setAttribute('aria-label',active?'Remove from saved':'Save stop')
}
function choose(s,scroll=false){
 selected=s;limit=6;result=null
 history.replaceState(null,'','?stop='+s[0])
 $('h2').textContent=s[1];$('#code').textContent='Stop #'+s[0]
 star()
 document.querySelectorAll('.stop').forEach(b=>b.classList.toggle('active',b.querySelector('span').textContent.startsWith('Stop #'+s[0])))
 $('#rows').innerHTML='<div class="empty">Loading arrivals…</div>'
 $('#mode').textContent='Checking';$('#stamp').textContent=$('#note').textContent='';$('#more').hidden=true
 refresh()
 if(scroll&&innerWidth<=740)$('article').scrollIntoView({behavior:'smooth'})
}
let nextRefresh=0
async function refresh(){
 if(!selected)return
 let n=++version
 $('#refresh').disabled=true
 $('#countdown').textContent='…'
 $('#stamp').textContent='Updating…'
 try{
   const response=await fetch('/board/'+selected[0])
   const data=await response.json()
   if(n!==version)return
   result=data
   $('#stamp').textContent='Updated '+fmt.format(data.asOf?data.asOf*1000:Date.now())
   render()
 }catch{
   if(n===version){result=null;$('#stamp').textContent='Offline';$('#mode').textContent='Unavailable';$('#rows').innerHTML='<div class="empty">Couldn’t load arrivals. Try refreshing.</div>';$('#more').hidden=true;$('#note').textContent=''}
 }finally{if(n===version){nextRefresh=Date.now()+30000;$('#refresh').disabled=false;$('#countdown').textContent='(30s)'}}
}
function render(){
 if(!result)return
 const {rows,live,reason}=result
 $('#mode').className=live?'live':''
 $('#mode').innerHTML=live?'● Live predictions':icon('clock')+' Scheduled'
 $('#note').textContent=live?'WMATA · Refreshes every 30 seconds':reason+' · Times in ET'
 $('#rows').innerHTML=rows.slice(0,limit).map(([t,r,d])=>{
   const min=Math.max(0,Math.round((t*1000-Date.now())/60000))
   return `<div class="grid"><div class="badge">${esc(r)}</div><div>${esc(d)}</div><div class="eta">${min?'<b>'+min+'</b> min':'Due'}<span>${fmt.format(t*1000)}</span></div></div>`
 }).join('')||'<div class="empty">No departures available in the next 24 hours.</div>'
 $('#more').hidden=rows.length<=6
 $('#more').textContent=limit===6?'Show more ↓':'Show less ↑'
}
$('#more').onclick=()=>{limit=limit===6?60:6;render()}
$('#refresh').onclick=refresh
fetch('/stops').then(r=>r.json()).then(data=>{
 stops=data
 for(const s of stops)s.search=normalize([s[0],s[1],...s[4]].join(' '))
 document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>switchTab(b.id))
 q.oninput=()=>{tab='browse';showList()}
 q.onkeydown=e=>{if(e.key==='Enter')$('.stop')?.click()}
 $('#save').onclick=()=>{
    let id=selected[0]
    if(saved.has(id))saved.delete(id);else saved.add(id)
    localStorage.busboard=JSON.stringify([...saved]);star();if(tab==='saved')showList()
 }
 let id=new URLSearchParams(location.search).get('stop')||[...saved][0]||featured[0]
 if(!featured.includes(id)&&stops.some(s=>s[0]===id))q.value=id
 showList();choose(stops.find(s=>s[0]===id)||stops.find(s=>s[0]===featured[0])||stops[0])
 setInterval(()=>{
   if(document.hidden||$('#refresh').disabled)return
   const left=Math.ceil((nextRefresh-Date.now())/1000)
   if(left<=0)refresh()
   else $('#countdown').textContent='('+left+'s)'
 },1000)
 document.onvisibilitychange=()=>{if(!document.hidden)refresh()}
}).catch(()=>list.innerHTML='<div class="empty">Couldn’t load stops. Reload to retry.</div>')
