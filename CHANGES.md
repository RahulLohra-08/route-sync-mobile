# RouteSync mobile – Stage 2 redesign handover

Recovery point: git tag `pre-redesign-checkpoint` (exact upload, incl. your uncommitted WIP). Work is on branch `redesign/stage2`.
Backend was inspected only; **no backend file was changed**.

## 1. Verified integration matrix (from the uploaded backend source)
| Feature | Endpoint / destination | Role | Mobile |
|---|---|---|---|
| Session restore | `GET /api/v1/users/me` (NOT `/auth/me`) | any | unchanged |
| Token refresh | `POST /api/v1/auth/refresh {refreshToken}` | public | **new** `token-refresh.ts` |
| Logout | `POST /api/v1/auth/logout {refreshToken}` | public | now called |
| Trips list / detail | `GET /passenger/trips`, `/{id}`, `/route/{routeId}` | PASSENGER | used |
| Tracking snapshot | `GET /passenger/trips/{id}/tracking` (+`locationFresh`) | PASSENGER | **new** (was unused) |
| ETA | `GET /passenger/trips/{id}/eta?stopId=` | PASSENGER | **new** `TripEtaPanel` |
| Routes / stops | `GET /routes/{id}`, `/routes/{id}/stops/active`, `/routes/active`, `/routes/search` | authenticated | used |
| Driver trips + lifecycle | `GET /driver/trips`, `PATCH /{id}/start|complete|cancel` | DRIVER | used |
| GPS | STOMP `SEND /app/trips/{id}/location`; REST `PATCH /driver/trips/{id}/location` | DRIVER, trip IN_PROGRESS | rewritten |
| Live feed | STOMP `SUBSCRIBE /topic/trips/{id}/location` | PASSENGER/DRIVER(own)/ADMIN | rewritten |
| Ack / errors | `/user/queue/location-ack`, `/user/queue/errors` | any | now consumed |
Not in backend (so not built): push notifications/alerts, nearby-bus search, passenger trip history, driver-profile editing.

## 2. Defects found and fixed
1. **Home → bus detail passed `busId`; screen/backend need `tripId`** (every tap would 404).
2. **Driver sent speed in m/s; backend stores/uses km/h** → ETA 3.6× off. Now converted.
3. **Lat/lng not rounded**; backend has `@Digits(fraction=6)` so raw device doubles are likely rejected (by Bean Validation semantics; not run against your DB).
4. "GPS sent" shown on socket hand-off, before server ack; errors were wiped by the next send. Now ack-based; rejection persists until a later confirmation.
5. Refresh token never used; sessions died after 4 h and the socket retried forever. Now single-flight refresh, token refreshed before each WS connect, capped backoff (8 failures → `error` + Retry).
6. STOMP client: callbacks keyed per destination (two screens overwrote each other), Home unmount called global `disconnect()`, dev log printed the Bearer JWT, a server error rejected the connect promise.
7. Axios logged Authorization prefix, request bodies (OTP) and responses (tokens); `otp.tsx` logged OTP + full auth response. Removed.
8. Snapshot fabricated `lastLocationUpdate = new Date()`; old events could overwrite newer ones; `/routes/{id}/buses` destination did not exist. Removed/guarded.
9. Schedule countdown was labelled "Arriving shortly"; relabelled as *scheduled*. Real ETA only from `/eta`.
10. `.env` was tracked in git → untracked, `.env.example` added. Debug raw-WebSocket probe on driver home removed.
11. Dead code deleted (0 importers verified): `tracking.socket.ts` (546 lines), duplicate auth slice, 8 zero-byte placeholder files, dead Bus/Alerts tabs.

## 3. Files (mobile root-relative)
**Created:** `src/features/tracking/tracking.logic.ts`, `health-meta.ts`, `components/{TripTrackingView,TripEtaPanel}.tsx`; `src/components/tracking/{TrackingStatusPill,ConnectionBanner}.tsx`; `src/services/auth/token-refresh.ts`; `src/features/driver/DriverSessionProvider.tsx`, `components/{GpsStatusCard,DriverTripCard}.tsx`; `tests/tracking.logic.test.ts`; `.env.example`; `CHANGES.md`.
**Rewritten:** `services/websocket/stomp-client.ts`, `services/api/api-client.ts`, `services/auth/logout.service.ts`, `features/tracking/{tracking.types,tracking.slice,tracking.service}.ts`, `hooks/{useTripTracking,useDriverLocationBroadcaster}.ts`, `components/LiveBusMap.tsx`; passenger `track`, `trips`, `bus/[id]`, `route/[id]`; driver `_layout`, `index`, `trip`, `history`.
**Modified:** `AnimatedButton` (loading/variant/a11y, backward compatible), `theme/passenger.ts` (palette unified to emerald/navy), `utils/date.ts` + `ETACard` (honest labels), passenger Home (trip.id, no socket teardown, no dead alerts), `DashboardHero` (bell optional), tab layouts, `passenger.api.ts` (+getRouteById), `app-initializer.ts`, `otp.tsx`, `tsconfig.json`, `package.json` (+`test`,`typecheck`, devDep `@types/node`), `.gitignore`.
**Deleted:** see item 11, plus `raw-websocket-test.ts`.
**Inspected, intentionally unchanged:** auth screens/flow, token storage, `/users/me` restore, role navigation, `search.tsx`, profile screens (logout only), permission screens, `app.json`.

## 4. Verification actually run
- `tsc --noEmit`: clean before (baseline) and after.
- `npm test` (node:test): 11/11 pass – ordering guard, freshness, health states, GPS payload (rounding, m/s→km/h), `formatAgo`.
- `expo export --platform android`: bundle built.
- **Not run:** any device/emulator, the live Spring backend, real STOMP connect/reconnect, role-access calls, ESLint (no config exists), iOS. Treat reconnect behaviour as *implemented but unverified end-to-end*.

## 5. Run
```
cp .env.example .env     # set EXPO_PUBLIC_API_URL=http://<LAN-IP>:8080 (WS = same host + /ws)
npm install --legacy-peer-deps
npm run typecheck && npm test
npx expo start
```
**Maps:** Android dev/production builds need a Google Maps API key in app config (`android.config.googleMaps.apiKey`); `app.json` has none, so the map is blank outside Expo Go. Not added because the key is a secret – use `app.config.ts` reading an env var.

## 6. Manual test checklist
Passenger: login → Trips lists real trips → open an IN_PROGRESS trip → pin + "Live" → drag map (follow stops, Recenter appears) → kill driver GPS 30 s ("Signal delayed") → toggle airplane mode (Reconnecting → Offline → Retry) → restore (snapshot refetch, no jump backwards) → pick stop (ETA or backend's reason) → scheduled trip shows "not started".
Driver: Start trip (permission prompt first; double-tap = one request) → GPS card turns green only after ack → park 1 min (stays live via keep-alive) → background app (warning) → deny permission (Open Settings) → complete (confirm) → appears in History. Passenger account must get 403 on `/driver/trips`.

## 7. Known gaps / next
- Foreground-only GPS (no background-location config); a locked phone stops sharing.
- Timestamps are timezone-less server `LocalDateTime`; freshness therefore uses device receive time. Recommend the backend emit UTC/offset.
- No dedicated bus-search/nearby endpoint; no passenger history; no notifications backend.
- Stage 3: backend `/eta` exists and is wired; improve with route-progress/dwell data. Add a mock-STOMP integration test and ESLint.


---
# Round 4 - backend security fix, Admin role, background GPS, E2E tooling

## Reconciliation with updated_mobile_4.zip
Compiles, 39 tests at start. Regressions found and fixed again: passenger **Home** (bus-id navigation 404, app-wide socket teardown, dead Alerts link),
**LiveBusMap** (`onMapReady` guard missing -> the `setMapPadding` crash), driver profile, and 10 deleted files that had come back.
`tests/regression-guards.test.ts` now fails if any of these return (proven to fail on the old code).

## Backend (1 file, NOT compiled - Maven Central unreachable in my environment)
* **CRITICAL:** `POST /api/v1/auth/otp/send` (public) returned the OTP in the response body and printed it to stdout. With `/auth/otp/verify` that is a full account takeover for any phone number. Fixed in `controller/OtpController.java` (see `backend-fix/`). Syntax-checked with `javac` (same 38 missing-dependency errors before and after, 0 syntax errors).
* Rotate anything that may have been exposed, and stop using the phone-OTP path in production unless needed.
* Recommended (not applied): add `.exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))` so expired tokens get 401 instead of Spring's default 403.
* False alarm checked and cleared: `/api/v1/users/{id}` is ADMIN-only via URL rules.

## Mobile
| Area | Files |
|---|---|
| Role routing + guards | `features/auth/role-routing.ts`, `components/common/RoleGate.tsx`, `(passenger)|(driver)|(admin)/_layout.tsx`, `(auth)/welcome.tsx`, `(auth)/otp.tsx` (ADMIN no longer lands in passenger screens / dead-end alert) |
| Admin area | `features/admin/{admin.api,admin.logic,useAdminData,AdminTripRow}`, `app/(admin)/**` (Overview, Trips, Fleet, Profile, live trip monitor with Complete/Cancel + confirm). Admin map uses `/admin/trips/{id}` + STOMP because the snapshot endpoint is PASSENGER-only. |
| Tracking reuse | `useTripTracking` (pluggable snapshot source), `TripTrackingView` (`mode="admin"`, `footer`), `TripStopsPanel` (`etaEnabled`) |
| Background GPS | `services/location/background-location.ts`, hook + `GpsStatusCard`, `app/_layout.tsx`, `logout.service.ts`, `app.config.ts` (expo-location plugin options), dependency `expo-task-manager` |
| Auth | `services/auth/refresh-policy.ts`, `api/api-client.ts`: proactive refresh before expiry; refresh on 401 **or** 403 with an expired token |
| Profile | email is the sign-in ID -> now read-only; phone editable (`^[+]?[0-9]{10,15}$`) |
| Tooling | `scripts/e2e-smoke.mjs`, `scripts/contract-mock-server.mjs`, `docs/{SETUP,API,TESTING}.md`, `docs/backend.env.example`, npm scripts `e2e`, `e2e:mock-server` |

## Verification (what actually ran)
`tsc --noEmit` 0 errors - `npm test` 44/44 - Android Metro export OK - `expo prebuild` in a scratch copy produced the background-location permissions and Maps key entry in the manifest -
smoke script 22/22 against the **stand-in** server, and it FAILED correctly when I injected a passenger-publish leak and a speed-unit bug.
**Not run:** the real backend, PostgreSQL, SMTP, a device, GPS, Google Maps rendering, Android foreground-service merge, iOS, ESLint (none configured).

## Not implemented (and why)
Push notifications (needs Firebase/FCM credentials + backend device-token storage + sender); iOS setup (`ios.bundleIdentifier` absent); admin CRUD forms in the app (APIs exist; `npm run e2e` seeds data);
stop-by-stop progress / "mark stop reached" / SOS / student pass data (no backend support); dark mode.


---
# Round 5 - key-free live map (fixes "Google Maps still not working")
* New default map engine: OpenStreetMap tiles rendered in JS (`features/tracking/map/{mercator.ts,OsmMapView.tsx,useSmoothedPoint.ts}`, `components/{OsmBusMap,DriverPositionMap}.tsx`). No Google key/billing/SHA-1, no native rebuild (uses `expo-image`, already installed).
  Pan, pinch zoom, double-tap, +/- buttons, tap-a-stop, follow bus / Recenter, smooth marker + camera glide (reduce-motion aware), heading arrow, accuracy circle, stop pins, tile-failure notice, OSM attribution.
* `LiveBusMap.tsx` is now a selector (`src/config/map.ts`): `EXPO_PUBLIC_MAP_ENGINE=osm|google`; the Google implementation lives in `GoogleBusMap.tsx` (keeps the `onMapReady` crash guard). The driver Trip tab map no longer imports Google directly.
* `TrackingDiagnostics`: "Connection details" in the tracking sheet (API URL, socket state, last error, GPS age, map engine).
* Tests: `tests/mercator.test.ts` (tile index vs an independent slippy-map formula, viewport coverage at fractional zoom, pan exactness, fit-bounds, wrap-around) - 56/56 total.
* Verified: tsc 0 errors, 56 tests, Android Metro export. **Not verified:** touch gestures, rendering and tile loading on a device (no device, and the sandbox cannot reach any tile server).

---
# Round 6 - fixes from your screenshots (GPS "server rejected", Expo Go warning, grey map)
1. **Red "Could not process GPS update"** = backend `INTERNAL_ERROR` catch-all. Root cause found in the backend source: `@PreAuthorize` on the STOMP handler runs with an empty SecurityContext.
   Backend fix: `backend-fix/` (`StompSecurityContextInterceptor` + `WebSocketConfig`). *Syntax-checked only, not compiled; confirm via the stack trace in your backend console (see backend-fix/README.md).*
   App side (works before you rebuild the backend): `useDriverLocationBroadcaster` switches to the REST endpoint for 120 s when the socket reports `INTERNAL_ERROR` or never acks, and re-sends the last position immediately.
2. **"Background sharing is on" was wrong in Expo Go.** Fixed: `IS_EXPO_GO` detection, background APIs never called there (no more yellow warning), UI says it needs the installed app, and "on" is shown only if the service really started.
3. **Grey map / "tiles can't load"**: tile providers now fall back (your `EXPO_PUBLIC_TILE_URL` -> OpenStreetMap -> CARTO), the failure is probed and explained (HTTP 403/404/network), keys are redacted, invalid URLs are ignored with a warning, and "Connection details" shows the active source.
   Files: `map/tile-provider.ts`, `map/useTileProvider.ts`, `config/map.ts`, `OsmMapView.tsx`, `TrackingDiagnostics.tsx`. Docs: `docs/TROUBLESHOOTING.md`.
4. Tests: 66/66 (new: tile-provider logic, regression guards for Expo Go, REST fallback, tile fallback). tsc 0 errors. Android Metro export OK.
**Not verified:** the backend compile/run, any device behaviour, real tile/MapTiler responses (the sandbox cannot reach tile servers or Maven Central).

---
# Round 7 - premium redesign against the new brief (audit first)
Full audit, status matrix and generated file-by-file list: `docs/AUDIT_AND_PLAN.md`. Missing-endpoint contracts: `docs/MISSING_ENDPOINTS.md`.
* **Passenger (4 tabs: Home, Explore, Track, Profile):** green-header Home with location-aware nearby buses/stops, active bus, labelled baseline recommendation, routes; Explore = search over buses/routes/stops with suggestions, recents, filters; tracking gets a 3-snap expandable sheet, "you are here", stop-to-stop line, delay + occupancy, and an ETA block with quality, calculated-at and change-vs-previous.
* **Driver (4 tabs: Dashboard, Trips, Bus, Profile + full-screen Active Trip):** slide-to-start/complete, GPS + link indicators, trip time, occupancy editor, stop list with distances.
* **Shared components:** AppHeader, SearchBar, Primary/SecondaryButton, ConfirmationModal, SlideToConfirm, OccupancyIndicator, GPS/Network indicators, TrackingBottomSheet, RecommendationCard, StopRow, RouteListItem.
* **Backend patch added** (`backend-fix/`): driver occupancy endpoint (+ the earlier STOMP SecurityContext and OTP fixes). Not compiled.
* **Not built (no backend support, documented):** notifications, stop-arrival progress / "mark stop reached", road-geometry polyline, server recommendations, stop search/nearby endpoints, en-route delay.
* **Verified:** tsc 0 errors, 86 tests, Android Metro export. **Not verified:** any on-device behaviour (sheet gestures, slide control, map tiles), the real backend, the occupancy patch at runtime, location permission flows.
