# GitHub Pages and Cloudflare

The static site lives in docs/. GitHub Pages can publish that folder directly from main, including on a project subpath. The mobile home is index.html. Desktop, archive and help are separate HTML files. All schedules and favorites are handled by the browser. Keep the API key out of the Pages folder, Git history and client scripts.

## Build the timetable

From the project root run `python pages/build.py` to make a schedule-only site. To enable live arrivals supply the Worker URL as the first argument. Rebuild after changing the Python app's front end or replacing data.zip. The Pages script reads only the GTFS index, calendar, trip mapping and stop schedules. It uses compressed JSON and requires a modern browser with DecompressionStream support.

## Live predictions

From pages/ run `npm ci` with Node 22 or newer. Authenticate with `npx wrangler login`. Set the Worker name in wrangler.jsonc to a new name on your account. Run `npx wrangler deploy` and `npx wrangler secret put WMATA_API_KEY` and paste the key in the hidden prompt. To restrict browser access to a single Pages host, configure PAGES_ORIGIN to its HTTPS origin without a path. CORS does not limit direct requests. Monitor the Worker and WMATA quotas before promoting the link. Response caches are local to each Cloudflare edge location.

From the project root run `python pages/build.py https://your-worker.your-subdomain.workers.dev` with your Worker origin. Test with `python -m http.server 4312 --directory docs`. Commit docs/ and publish main /docs in Settings → Pages. Check the Stop 1001185 link for the live label and vehicle numbers. If a feed is unavailable, untracked or more than two minutes old, times are explicitly marked scheduled. Static data expires and must be updated separately.
