"""One WMATA full-network snapshot shared by all active stop views."""
import http.client
import json
import threading
import time
import urllib.request
from urllib.error import HTTPError
from google.transit import gtfs_realtime_pb2 as gt
from google.protobuf.message import DecodeError

URL = 'https://api.wmata.com/gtfs/bus-gtfsrt-tripupdates.pb'
MAX_AGE = 120

class Feed:
    def __init__(self, data):
        self.trips = json.loads(data.read('trips'))
        self.lock = threading.Lock()
        self.next_check = self.timestamp = 0
        self.rows = {}
        self.error = ''

    def parse(self, raw):
        msg = gt.FeedMessage.FromString(raw)
        stamp = msg.header.timestamp
        if not msg.IsInitialized() or msg.header.incrementality or not -30 <= time.time()-stamp <= MAX_AGE:
            raise ValueError('Stale or incomplete feed')
        rows = {}
        for entity in msg.entity:
            t = entity.trip_update
            record = self.trips.get(t.trip.trip_id)
            if (entity.is_deleted or not record or not t.vehicle.id or
                    t.trip.schedule_relationship != 0 or not -30 <= stamp-t.timestamp <= MAX_AGE):
                continue
            route, destination, pickups = record
            for s in t.stop_time_update:
                if s.schedule_relationship != 0 or s.stop_sequence not in pickups:
                    continue
                eta = s.arrival.time or s.departure.time
                if eta >= stamp-20:
                    rows.setdefault(s.stop_id, []).append((eta, route, destination, t.vehicle.id, t.timestamp))
        return stamp, rows

    def get(self, stop, key):
        with self.lock:
            if time.monotonic() >= self.next_check:
                try:
                    req = urllib.request.Request(URL, headers={'api_key':key,'Cache-Control':'no-cache'})
                    with urllib.request.urlopen(req,timeout=8) as response:
                        self.timestamp, self.rows = self.parse(response.read())
                    self.error = ''
                except HTTPError as exc:
                    self.error = {401:'WMATA key rejected',403:'WMATA access denied',429:'WMATA request limit'}.get(exc.code,'WMATA feed unavailable')
                except (http.client.HTTPException,OSError,ValueError,DecodeError,urllib.error.URLError):
                    self.error = 'WMATA feed unavailable or stale'
                self.next_check = time.monotonic()+25
            now = time.time()
            if now-self.timestamp <= MAX_AGE:
                entries = sorted(r for r in self.rows.get(stop,[]) if r[0]>=now-15 and now-r[4]<=MAX_AGE)
                if entries:
                    return dict(live=True,asOf=self.timestamp,rows=[r[:4] for r in entries])
            return dict(live=False,reason=self.error or 'No current vehicle predictions')
