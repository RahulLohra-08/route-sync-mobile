# Testing RouteSync

## A. Automated checks (no backend needed)
```bash
npm run typecheck     # tsc --noEmit
npm test              # 44 unit + regression-guard tests (node:test)
```
What they cover: tracking ordering/freshness/health rules, GPS payload (6-decimal rounding, m/s -> km/h), role routing, admin summaries/filters,
profile validation, token-refresh policy (401, expired-token 403), stop-list collapsing, and **regression guards** that fail if previously fixed bugs
come back (bus-id navigation, global socket teardown, missing `onMapReady` guard, revived dead files, missing `RoleGate`).

## B. End-to-end against YOUR backend (the real proof)
Start PostgreSQL + the backend (docs/SETUP.md), make three accounts (one each of ADMIN, DRIVER, PASSENGER), then:
```bash
API_URL=http://localhost:5000 \
ADMIN_EMAIL=admin@example.com DRIVER_EMAIL=driver@example.com PASSENGER_EMAIL=pax@example.com \
npm run e2e
```
It asks for each emailed code (or set `ADMIN_OTP` etc. / `ADMIN_TOKEN` etc.) and then checks, printing PASS/FAIL per step:
login + roles - seed route/stops/bus/driver/trip through the admin API - 401/403 role checks - driver start -
invalid-JWT STOMP CONNECT rejected - driver streams 3 GPS points and **passenger and admin receive each one live**, driver gets acks -
snapshot position/speed(km/h)/freshness - **passenger cannot publish GPS** - invalid latitude rejected on `/user/queue/errors` -
**reconnect recovery** (missed point returned by the snapshot) - complete trip and GPS after completion rejected.
It creates `E2E*` records and ends with the trip COMPLETED; use a development database.

`npm run e2e:mock-server` starts a stand-in server written from the source. It only proves the script itself works (see "What was verified").

## C. Manual test per role (device build with a Maps key)
**Admin**: sign in -> lands on *Overview* (no passenger screens) -> counts match the database -> *Trips*: filter Live/Scheduled, search by bus ->
open a live trip: map shows the bus, status pill goes Live within ~12 s of driver GPS -> *Fleet*: buses/routes -> Complete/Cancel asks for confirmation.
**Driver**: sign in -> Home shows assigned trip -> *Start trip*: location prompt, then (optional) *Allow background location* ->
GPS card turns green "Sharing live location" only after the server ack -> walk or use emulator route playback ->
switch to another app: notification "RouteSync trip in progress" stays and the passenger map keeps moving -> airplane mode: card warns, recovers on reconnect ->
*Complete trip* (confirm) -> trip moves to History and sharing stops.
**Passenger**: sign in -> Buses/Trips lists real data -> open the live trip: Live pill, marker glides, drag map = Recenter button -> pick a stop: ETA or the server's reason ->
"Set as my stop" and reopen the trip: it opens on your stop -> toggle airplane mode: Reconnecting -> Offline -> recovers and shows the newest position.
**Role isolation**: deep-link or navigate as a passenger to a driver/admin screen -> you are redirected to your own home; call `/api/v1/driver/trips` with a passenger token -> 403.
**Session**: wait for / force token expiry -> the app refreshes silently; delete the refresh token -> you are returned to the sign-in screen.

## D. What was verified in the build environment vs. what was not
Verified: type-check, 44 unit/regression tests, Android Metro bundle, the generated Android manifest contains the background-location permissions and the Maps key entry,
the smoke script against a **stand-in server** (22/22; and it correctly FAILED when I injected a passenger-publish leak and a speed-unit bug).
**Not verified (no Maven Central, no device in that environment):** compiling/running the Spring backend, real PostgreSQL, real SMTP, Google Maps rendering,
real GPS, Android foreground-service behaviour, STOMP behaviour of your actual server, iOS. Run section B and C to close those gaps.

## E. Acceptance flows (real backend)
**Passenger:** Login -> *Home* (location prompt; active bus, nearby buses/stops appear after you allow location) -> tap the search bar -> *Explore*: type a bus number, a route name, a destination and a stop name (each finds its own result type; suggestions and recents appear) -> open a route (ordered stops) -> open a bus -> *Track*: marker moves without refresh, drag the sheet (collapsed / half / full) or tap its handle, pick a stop (ETA with quality, "calculated ... ago", change vs previous), tap the locate button -> check delay/occupancy lines -> *Profile*.
**Driver:** Login -> *Dashboard* (bus, trip, GPS + link pills) -> slide to start (location prompt first) -> *Open active trip*: GPS turns green only after the server confirms; change passengers on board and Save (needs the occupancy backend patch, otherwise the editor says it is unsupported) -> slide to complete -> *Trips* -> History.
**Admin:** *Overview* -> *Trips* -> open the same live trip and watch the same GPS points.
**Failure checks:** airplane mode (Reconnecting -> Offline -> recovers), deny location (clear prompts, no crash), slide twice quickly (one request), search for gibberish (empty state, not a blank screen).
