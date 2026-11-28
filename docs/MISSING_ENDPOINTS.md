# Missing backend endpoints (contracts)

Per the brief: nothing below is called by the app unless it exists. Each item gives the expected request/response, the backend work, and where the app will plug in.
Status of the first item: **a patch is provided** (`backend-fix/`).

## 1. Driver occupancy update  - PATCH PROVIDED
`PATCH /api/v1/driver/trips/{tripId}/occupancy` (role DRIVER, own trip, status BOARDING or IN_PROGRESS)
```json
// request
{ "currentOccupancy": 23 }
// response 200: the updated TripResponse (same shape as GET /driver/trips)
// 400: occupancy > totalSeats, negative, wrong status, or not your trip   404: trip not found
```
Backend: `UpdateOccupancyRequest` (record), `TripService.updateOccupancyByDriver`, impl reusing `validateOccupancy`, controller method. Optional: broadcast on the trip topic so passengers see seats change without refreshing.
App: `driverApi.updateOccupancy` -> `DriverSessionProvider.updateOccupancy` -> `OccupancyEditor`. If the server answers 404/405 "no resource" the editor locks and shows an explanation.

## 2. Notifications  - BLOCKED
```
GET   /api/v1/notifications?page=0&size=20   -> [{ id, type: "DELAY|DEVIATION|ETA_CHANGE|TRIP_UPDATE|SERVICE", title, body, tripId?, routeId?, createdAt, read }]
PATCH /api/v1/notifications/{id}/read
STOMP subscribe /user/queue/notifications     -> same object, pushed live
```
Backend: a `notifications` table + creator hooks (trip started late, trip cancelled, ETA changes beyond a threshold), user-queue broadcast; add the destination to `WebSocketAuthorizationService`. Push (FCM) additionally needs Firebase credentials and device-token storage.
App: `NotificationCard` + a notifications screen/bell, fed by a `useNotifications` hook on the existing STOMP client.

## 3. Stop-arrival events / route progress  - BLOCKED
```
POST /api/v1/driver/trips/{tripId}/stops/{stopId}/arrive   -> { tripId, stopId, arrivedAt }
GET  /api/v1/passenger/trips/{tripId}/progress             -> { currentStopId, stops: [{ stopId, status: "COMPLETED|CURRENT|UPCOMING", arrivedAt? }] }
STOMP /topic/trips/{tripId}/progress                        -> same event
```
Backend: `trip_stop_events` table, driver-only POST with ordering/ownership checks, publish after commit.
App: `RouteStops` already isolates stop rendering (`StopRow`); completed/current/upcoming states, a progress line and "Mark stop reached" plug in there. Until then stops are never shown as passed.

## 4. Route geometry (polyline)  - BLOCKED
`GET /api/v1/routes/{routeId}/geometry` -> `{ routeId, encodedPolyline | geojson, distanceKm, source: "OSRM" }` (the backend already calls OSRM for ETA; persist or proxy the geometry).
App: swap the straight stop-to-stop line in `OsmBusMap` / `GoogleBusMap` for the returned points (the `lines` prop already exists).

## 5. Recommendations  - BLOCKED
`GET /api/v1/passenger/recommendations?destinationStopId=&fromLat=&fromLng=` -> `[{ tripId, score, reasons: ["..."], etaMinutes, occupancyPercent }]`.
App: replace `recommend.logic.ts` (baseline) output with the server list; `RecommendationCard` already renders `reasons`.

## 6. Stop search / nearby  - BLOCKED (workaround in place)
`GET /api/v1/stops/search?q=` and `GET /api/v1/stops/nearby?lat=&lng=&radiusMeters=` -> `[{ id, stopName, latitude, longitude, routeId, routeCode, distanceMeters? }]`.
App today builds an index from `/routes/active` + `/routes/{id}/stops/active` (one request per route). Replace `useStopIndex` with these calls when available.

## 7. Delay information  - BLOCKED (partial)
Start delay is computed from `scheduledStartTime` vs `actualStartTime`. Delay *en route* needs a server value, e.g. `delayMinutes` on `TripResponse`/ETA, derived from stop timetable offsets vs. progress.
