import Pbf from 'pbf'

const URL_FEED='https://api.wmata.com/gtfs/bus-gtfsrt-tripupdates.pb'

// Read just the fields of GTFS Realtime relevant to a tracked arrival.
function header(tag,h,p){
  if(tag===2)h.incremental=p.readVarint()
  if(tag===3)h.asOf=p.readVarint()
}
function trip(tag,t,p){
  if(tag===1)t.id=p.readString()
  if(tag===4)t.relationship=p.readVarint()
}
function vehicle(tag,t,p){
  if(tag===1)t.bus=p.readString()
}
function event(tag,e,p){
  if(tag===2)e.time=p.readVarint()
}
function stop(tag,s,p){
  if(tag===1)s.seq=p.readVarint()
  if(tag===2)s.arrival=p.readMessage(event,{}).time
  if(tag===3)s.departure=p.readMessage(event,{}).time
  if(tag===4)s.id=p.readString()
  if(tag===5)s.relationship=p.readVarint()
}
function update(tag,t,p){
  if(tag===1)p.readMessage(trip,t)
  if(tag===2)t.stops.push(p.readMessage(stop,{}))
  if(tag===3)p.readMessage(vehicle,t)
  if(tag===4)t.stamp=p.readVarint()
}
function entity(tag,t,p){
  if(tag===2)t.deleted=p.readBoolean()
  if(tag===3)p.readMessage(update,t)
}
function message(tag,feed,p){
  if(tag===1)p.readMessage(header,feed)
  if(tag!==2)return
  const t=p.readMessage(entity,{stops:[]})
  if(t.deleted||t.relationship||!t.id||!t.bus||!t.stamp)return
  for(const s of t.stops){
    const time=s.arrival||s.departure
    if(!time||s.relationship||!s.id)continue
    ;(feed.byStop[s.id]??=[]).push([time,t.id,t.bus,s.seq,t.stamp])
  }
}
export function decode(raw){
  const feed=new Pbf(raw).readFields(message,{byStop:Object.create(null)})
  if(feed.incremental||!feed.asOf)throw Error('Invalid snapshot')
  return feed
}

let pending, retryAfter=0
async function snapshot(env,ctx,origin){
  // Share one upstream request across stop IDs in the same edge cache.
  const cacheKey=new Request(origin+'/internal/feed')
  let response=await caches.default.match(cacheKey)
  if(!response){
    const source=await fetch(URL_FEED,{headers:{api_key:env.WMATA_API_KEY},redirect:'manual'})
    if(!source.ok)throw Error('WMATA HTTP '+source.status)
    response=new Response(source.body,{headers:{'Cache-Control':'public, max-age=25'}})
    ctx.waitUntil(caches.default.put(cacheKey,response.clone()))
  }
  return decode(await response.arrayBuffer())
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url)
    const match=url.pathname.match(/^\/board\/(\d{7})$/)
    if(request.method!=='GET'||!match)return new Response('Not found',{status:404})
    const headers={'Access-Control-Allow-Origin':env.PAGES_ORIGIN||'*','Cache-Control':'no-store'}
    try{
      if(!env.WMATA_API_KEY)throw Error('Missing key')
      if(Date.now()>=retryAfter){
        retryAfter=Date.now()+25000
        pending=snapshot(env,ctx,url.origin)
      }
      const {asOf,byStop}=await pending
      const age=Date.now()/1000-asOf
      if(age>120||age< -30)throw Error('Stale')
      return Response.json({asOf,updates:byStop[match[1]]||[]},{headers})
    }catch(error){
      return Response.json({error:'Live feed unavailable',reason:/^(WMATA HTTP [0-9]{3}|Stale|Invalid snapshot|Missing key)$/.test(error.message)?error.message:error.name},{status:503,headers})
    }
  }
}
