# busETA classic mobile interface

For the public web version see [GitHub Pages and Cloudflare](pages/README.md).

The default page and /m/index use the reconstructed mobile UI. Search for a stop code, street or route. The Desktop Site link opens the earlier Busboard interface. Visit http://localhost:8000/archive to view the historical May 27, 2024 Edmonston Rd+Decatur St example. Its T14 results are static. The stop links lead to current timetable entries.

The mobile markup was adapted from the supplied snapshot. Archive scripts, analytics, session identifiers and external API credentials are excluded. Agency header colors and sizing are approximate. The home and arrival screens were reconstructed using the same mobile conventions. This is an independent project.

Styles and icons adapted from [OneBusAway NYC](https://github.com/camsys/onebusaway-nyc/tree/master/onebusaway-nyc-acta-webapp/src/main/webapp/css/mobile) under Apache 2.0. Lato is distributed under the SIL Open Font License. Both licenses are in classic/. The [Metro mark](https://commons.wikimedia.org/wiki/File:WMATA_Metro_Logo_small.svg) belongs to WMATA.

## Run locally

Install Python 3.10 or newer. From the extracted project directory run

    python -m pip install -r requirements.txt
    python start.py

Paste your WMATA key into the hidden terminal prompt. Press Enter for schedule-only mode. The local launcher opens your browser and keeps the key in memory. Close it with Ctrl+C. For an unattended server set WMATA_API_KEY to the key or WMATA_KEY_FILE to a private file path, then run python server.py. The server defaults to loopback port 8000. Never include a key in a URL, client script, Git commit or archive.

Try stop 1001185. Both interfaces refresh every 30 seconds while visible. Nearby requests predictions for the first five stops. One server cache shares the WMATA GTFS Realtime Trip Updates feed across all stops for 25 seconds. Results require a tracked vehicle, a matching scheduled trip and an allowed pickup. Canceled trips, skipped stops, untracked runs and data older than two minutes are excluded. Live coverage may omit later scheduled trips. When there are no usable predictions the board shows scheduled departures only. The static archive is unchanged.

## Update schedules

The bundled data.zip is derived from [WMATA Metrobus GTFS via Mobility Database](https://mobilitydatabase.org/feeds/mdb-1846), snapshot mdb-1846-202612230046. Feed validity is December 22, 2026 through July 3, 2027. Individual service calendars can end earlier. Refresh whenever service changes. Download the applicable current GTFS ZIP from that page, run the following and restart the server.

    python build.py /path/to/gtfs.zip

Run tests with python -m unittest. Live tests use mocked responses. The 7,551 indexed stops have scheduled pickups in the bundled feed. The initial list features downtown DC stops. Search covers the full index.
