"""Build a compressed stop index from a WMATA bus GTFS archive."""
import csv, io, json, sys, zipfile, collections, os
z=zipfile.ZipFile(sys.argv[1])
def rows(name):
    stream=io.TextIOWrapper(z.open(name+'.txt'),encoding='utf-8-sig')
    return csv.reader(stream)
def records(name):
    it=rows(name)
    next(it)
    return it
stops={r[0]:[r[1],r[2].replace('+',' & '),float(r[4]),float(r[5])] for r in records('stops')}
trips={r[2]:(r[0],r[1],r[3]) for r in records('trips')}
pickups=collections.defaultdict(list)
times=collections.defaultdict(lambda:collections.defaultdict(list))
for t,a,d,s,seq,p,*rest in records('stop_times'):
    if p=='1' or not d:continue
    pickups[t].append(int(seq))
    h,m,b=map(int,d.split(':'))
    times[s][trips[t]].append(h*3600+m*60+b)
with zipfile.ZipFile('data.tmp','w',8) as out:
    def put(k,v):out.writestr(k,json.dumps(v,separators=(',',':')))
    index=[]
    for s,groups in times.items():
        stop=stops[s]
        index.append(stop+[sorted(set(k[0] for k in groups))])
        put(stop[0],[[*k,sorted(v)] for k,v in groups.items()])
    index.sort(key=lambda x:-len(x[-1]))
    print(len(index),index[:5])
    put('index',index)
    put('trips',{t:[trips[t][0],trips[t][2],seqs] for t,seqs in pickups.items()})
    put('calendar',[list(records(k)) for k in ['calendar','calendar_dates','feed_info']])
os.replace('data.tmp','data.zip')
