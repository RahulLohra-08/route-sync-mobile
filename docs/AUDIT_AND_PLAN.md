# RouteSync redesign: audit, status matrix and change plan (round 7)

Everything below was checked against the backend source and the mobile code, not assumed.

## 1. Existing implementation (what I found and kept)
**Kept unchanged:** email-OTP login, JWT storage, Axios client + token refresh, Redux Toolkit store, Expo Router groups, role guards, STOMP client (single shared connection, backoff, resubscribe), tracking hooks, admin area, profile, background-GPS service, map engine selector.
**Backend facts that drive the design** (see `docs/API.md` for the full table): stops exist only *per route*; occupancy can be changed only by ADMIN; there is no endpoint for notifications, recommendations, route geometry, stop-arrival events, stop search/nearby, or delay.

## 2. Status matrix against the brief
Legend: **DONE** = built on real backend data - **DERIVED** = computed on the phone from real fields and labelled as such - **BLOCKED** = needs a backend endpoint (contract in `docs/MISSING_ENDPOINTS.md`) - **PATCH** = backend patch provided in `backend-fix/`.

| Brief item | Status | How / where |
|---|---|---|
| Passenger Home: greeting, search, current location, active bus, nearby buses/stops, recommended, recent searches, live-tracking access | DONE / DERIVED | `app/(passenger)/(tabs)/index.tsx`. Nearby = straight-line distance from the phone to live trips' GPS and to stops loaded per route. "Popular routes" is shown as **Routes**: the backend has no popularity data. |
| Bus search (bus no., route, destination, stop), suggestions, recents, filters, empty/loading/error | DONE | `explore.tsx` + `features/explore/*`. Stop search uses a stop index built from all active routes (`features/stops/useStopIndex.ts`) because there is no stop-search endpoint. Recents are device-local. |
| Route details: ordered stops, duration, distance, active buses/trips, animated timeline | DONE (existing) | `app/(passenger)/route/[id].tsx` + `features/routes/RouteStops.tsx` |
| Live tracking map: bus marker, my location, route line, stops, speed, last update, connection, ETA, expandable sheet, recenter/select | DONE / DERIVED | `TripTrackingView`, `TrackingBottomSheet` (3 snap points), `OsmMapView`/`GoogleBusMap`. **Route line = straight line through ordered stops, not the road path** (no geometry endpoint). |
| "Next stop" and "remaining distance" | PARTLY | Remaining distance = backend ETA `distanceKm` for the *selected* stop. A true "next stop" needs stop-arrival events. **BLOCKED** |
| Dynamic ETA with minutes, time, last calculation, GPS freshness, reliability | DONE | `TripStopsPanel`: server ETA only; quality from `locationFresh` + `calculationMethod` (`etaQuality`), "calculated ... ago", change vs previous estimate. Nothing invented. |
| Smart recommendation with reasons | DERIVED | `features/recommend/recommend.logic.ts`: labelled *baseline ranking on your phone* (destination match, status, delay, seats, optional server ETA). No backend recommender exists. **BLOCKED** for a real one. |
| Occupancy indicators | DONE | `OccupancyIndicator` from `currentOccupancy / totalSeats`; thresholds are UI-only. |
| Passenger notifications (delay, deviation, ETA change, service info) | **BLOCKED** | No notification endpoint/events. Delay *at trip start* is shown (scheduled vs actual start). |
| Passenger tabs Home / Explore / Track / Profile | DONE | `(passenger)/(tabs)/_layout.tsx` |
| Driver dashboard: profile, bus, route, next trip, status, GPS + network, start | DONE | `(driver)/(tabs)/index.tsx` |
| Assigned trips + history | DONE | `(driver)/(tabs)/trips.tsx` |
| Active trip: map, GPS, link status, occupancy, duration, complete, view route | DONE / PATCH | `(driver)/active-trip.tsx`. Occupancy update needs the new endpoint (**PATCH**); the UI locks and says so if it is missing. |
| Completed / remaining stops, "mark stop reached", skip stop | **BLOCKED** | No stop-progress model. Stops are shown with straight-line distance from the bus, never as "completed". |
| Driver GPS: permissions, periodic updates, validation, recovery, battery-conscious, only with an active authorized trip | DONE | existing `useDriverLocationBroadcaster` + background service + REST fallback. |
| Driver tabs Dashboard / Trips / Bus / Profile | DONE | `(driver)/(tabs)/_layout.tsx` |
| Shared components (AppHeader, SearchBar, Primary/SecondaryButton, BusCard, RouteCard, StopCard, ETACard, OccupancyIndicator, GPS/Network indicators, LiveBusMarker, TrackingBottomSheet, RouteTimeline, EmptyState, ErrorState, Skeleton, ConfirmationModal) | DONE | `components/common/*`, `components/cards/*`, `components/tracking/*`; `LiveBusMarker` = the bus marker in `OsmMapView`, `RouteTimeline` = `RouteStops`, `StopCard` = `StopRow`. `NotificationCard` not built (no data source). |
| STOMP: single client, authorized subscriptions, snapshot after reconnect, cleanup | DONE (existing) | `services/websocket/stomp-client.ts`, `useTripTracking` |
| Error/edge states (offline, timeout, expired session, no GPS permission, stale GPS, no ETA, OSRM failure, validation) | DONE | per-screen states; ETA `message`/`calculationMethod` surface OSRM fallbacks. |
| Research-ready observations (ETA changes, GPS freshness, accuracy/speed, lifecycle timestamps) | DONE | ETA delta + quality shown; driver sends accuracy/speed; start delay from lifecycle timestamps. No fabricated accuracy numbers. |
| Admin observes the same active trip | DONE | `(admin)/trip/[id].tsx` |

## 3. File-by-file changes (generated by diffing against the previous delivery)
**CREATE (24)**
- `src/app/(driver)/(tabs)/trips.tsx`
- `src/app/(driver)/active-trip.tsx`
- `src/app/(passenger)/(tabs)/explore.tsx`
- `src/components/cards/RecommendationCard.tsx`
- `src/components/cards/RouteListItem.tsx`
- `src/components/cards/StopRow.tsx`
- `src/components/common/AppHeader.tsx`
- `src/components/common/ConfirmationModal.tsx`
- `src/components/common/PrimaryButton.tsx`
- `src/components/common/SearchBar.tsx`
- `src/components/common/SlideToConfirm.tsx`
- `src/components/tracking/OccupancyIndicator.tsx`
- `src/components/tracking/StatusIndicators.tsx`
- `src/components/tracking/TrackingBottomSheet.tsx`
- `src/features/driver/components/OccupancyEditor.tsx`
- `src/features/driver/driver.logic.ts`
- `src/features/explore/search.logic.ts`
- `src/features/explore/useRecentSearches.ts`
- `src/features/location/usePassengerLocation.ts`
- `src/features/recommend/recommend.logic.ts`
- `src/features/stops/stopIndex.logic.ts`
- `src/features/stops/useStopIndex.ts`
- `src/features/trips/trip.metrics.ts`
- `tests/explore-reco-metrics.test.ts`

**MODIFY (16)**
- `src/app/(driver)/(tabs)/_layout.tsx`
- `src/app/(driver)/(tabs)/bus.tsx`
- `src/app/(driver)/(tabs)/index.tsx`
- `src/app/(driver)/_layout.tsx`
- `src/app/(passenger)/(tabs)/_layout.tsx`
- `src/app/(passenger)/(tabs)/index.tsx`
- `src/app/(passenger)/(tabs)/track.tsx`
- `src/features/driver/DriverSessionProvider.tsx`
- `src/features/driver/components/DriverTripCard.tsx`
- `src/features/driver/driver.api.ts`
- `src/features/tracking/components/GoogleBusMap.tsx`
- `src/features/tracking/components/OsmBusMap.tsx`
- `src/features/tracking/components/TripStopsPanel.tsx`
- `src/features/tracking/components/TripTrackingView.tsx`
- `src/features/tracking/map/OsmMapView.tsx`
- `tests/regression-guards.test.ts`

**REMOVE (5, each justified)**
- `src/app/(driver)/(tabs)/history.tsx` - merged into the Trips tab (History segment)
- `src/app/(driver)/(tabs)/trip.tsx` - moved to `src/app/(driver)/active-trip.tsx` (full-screen operational view)
- `src/app/(passenger)/(tabs)/buses.tsx` - merged into Explore (Buses segment)
- `src/app/(passenger)/(tabs)/trips.tsx` - merged into Explore (trips are reached through buses/routes)
- `src/app/(passenger)/search.tsx` - superseded by Explore (buses + routes + stops search)

**KEEP:** everything else, notably `services/auth/*`, `services/api/api-client.ts`, `store/*`, `services/websocket/stomp-client.ts`, `features/auth/*`, `features/admin/*`, `features/profile/*`.

Backend (`backend-fix/`): `StompSecurityContextInterceptor` + `WebSocketConfig` (GPS over WebSocket), `OtpController` (OTP leak), and the occupancy endpoint (`UpdateOccupancyRequest`, `TripService`, `TripServiceImpl`, `DriverTripController`). Syntax-checked with `javac`, **not compiled** (no Maven Central access here).

## 4. Redux / navigation / WebSocket changes
- Redux: no new slices. Shared tracking state unchanged; recents and "my stop" are device-local; stop index is a module cache.
- Navigation: passenger 5 -> 4 tabs, driver 5 -> 4 tabs (+ full-screen `active-trip`).
- WebSocket: unchanged (already one shared client).

## 5. Testing
`npm run typecheck`, `npm test` (86 tests), `npm run e2e` against your backend (docs/TESTING.md). New manual checks: Explore search (bus no., route, destination, stop), nearby with/without location permission, slide-to-start/complete, occupancy save (with and without the backend patch), sheet drag/tap/accessibility actions.
