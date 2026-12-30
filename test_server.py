import datetime as dt
import io, unittest, time
from unittest.mock import patch
from google.transit import gtfs_realtime_pb2 as gt
import server

class Tests(unittest.TestCase):
    def setUp(self):
        server.feed.next_check=server.feed.timestamp=0
        self.now=int(time.time())
        self.feed=gt.FeedMessage()
        self.feed.header.gtfs_realtime_version='2.0'
        self.feed.header.timestamp=self.now
        trip=self.feed.entity.add(id='demo').trip_update
        self.trip=trip
        trip.timestamp=self.now
        trip.vehicle.id='1234'
        trip.trip.trip_id=next(iter(server.feed.trips))
        stop=trip.stop_time_update.add(stop_id='1001185')
        stop.stop_sequence=server.feed.trips[trip.trip.trip_id][2][0]
        stop.arrival.time=self.now+120

    def test_schedule(self):
        now=dt.datetime(2026,12,30,12,tzinfo=server.east)
        rows=server.scheduled('1001185',now)
        self.assertGreater(len(rows),6)
        self.assertEqual(rows,sorted(rows))

    @patch.object(server,'key','example')
    @patch('urllib.request.urlopen')
    def test_live(self,request):
        request.return_value=io.BytesIO(self.feed.SerializeToString())
        result=server.board('1001185')
        self.assertTrue(result['live'])
        self.assertEqual(result['rows'][0][3],'1234')
        self.assertEqual(request.call_args.args[0].get_header('Api_key'),'example')
        server.board('3001554')
        request.assert_called_once()

    @patch.object(server,'key','example')
    @patch('urllib.request.urlopen',side_effect=TimeoutError)
    def test_timeout(self,request):
        self.assertFalse(server.board('1001185')['live'])

    def test_exclusions(self):
        def rows():
            return server.feed.parse(self.feed.SerializeToString())[1]
        self.trip.trip.schedule_relationship=3
        self.assertFalse(rows())
        self.trip.trip.schedule_relationship=0
        self.trip.stop_time_update[0].schedule_relationship=1
        self.assertFalse(rows())
        self.trip.stop_time_update[0].schedule_relationship=0
        self.trip.timestamp-=180
        self.assertFalse(rows())
        self.feed.header.timestamp-=180
        self.assertRaises(ValueError,rows)
