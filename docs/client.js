window.liveServer="https://buseta-arrivals.buseta-live.workers.dev";
// GitHub Pages has no server runtime. Compute timetable departures in the browser.
const arrivals = (() => {
  const memo = new Map()
  function data(file) {
    if (!memo.has(file)) memo.set(file, fetch('data/'+file+'.json.gz').then(async response=>{
      if(!response.ok) throw Error('Data unavailable')
      const bytes = new Uint8Array(await response.arrayBuffer())
      if(bytes[0]!==31) return JSON.parse(new TextDecoder().decode(bytes))
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
    }).catch(error=>{memo.delete(file);throw error}))
    return memo.get(file)
  }
  const east = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'})
  function local(time) {
    const parts=Object.fromEntries(east.formatToParts(time).map(p=>[p.type,p.value]))
    return {date:parts.year+parts.month+parts.day,hour:Number(parts.hour)}
  }
  async function schedule(id,reason) {
    const [[calendar,exceptions,info], stops]=await Promise.all([data('calendar'),data(id.slice(0,5))])
    const now=Date.now()/1000, date=local(now*1000).date
    const rows=[]
    if(date<info[0][3]||date>info[0][4]) return {live:false,reason:'Schedule outside its valid dates',rows}
    const noon=Date.UTC(+date.slice(0,4),+date.slice(4,6)-1,+date.slice(6,8),12)
    for(let offset=-1;offset<=1;offset++) {
      const day=noon+offset*86400000
      const {date:d,hour}=local(day)
      const midnight=day/1000-hour*3600
      const weekday=(new Date(day).getUTCDay()+6)%7+1
      const active=new Set(calendar.filter(r=>r[8]<=d&&d<=r[9]&&r[weekday]==='1').map(r=>r[0]))
      for(const [service,when,kind] of exceptions) if(when===d) {
        if(kind==='1') active.add(service)
        else active.delete(service)
      }
      for(const [route,service,dest,times] of stops[id]) if(active.has(service)) {
        for(const t of times) if(midnight+t>=now&&midnight+t<now+86400) rows.push([midnight+t,route,dest])
      }
    }
    return {rows:rows.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1])).slice(0,60),live:false,reason}
  }
  async function board(id) {
    if(!/^\d{7}$/.test(id))throw Error('Invalid stop')
    if(!window.liveServer)return schedule(id,'Live feed not connected')
    try {
      const r=await fetch(window.liveServer+'/board/'+id,{signal:AbortSignal.timeout(9000),cache:'no-store'})
      if(!r.ok)throw Error('Feed error')
      const {asOf,updates}=await r.json()
      const now=Date.now()/1000
      if(!(now-asOf<=120&&now-asOf>=-30))throw Error('Stale feed')
      const trips=await data('trips')
      const rows=[]
      for(const [time,trip,bus,seq,stamp] of updates){
        const entry=trips[trip]
        if(entry&&entry[2].includes(seq)&&bus&&time>=now-15&&now-stamp<=120&&stamp<=now+30)
          rows.push([time,entry[0],entry[1],bus])
      }
      if(rows.length)return {live:true,asOf,rows:rows.sort((a,b)=>a[0]-b[0])}
      return schedule(id,'No current vehicle predictions')
    } catch {return schedule(id,'Live feed unavailable')}
  }
  return {board, stops:()=>data('index')}
})()
