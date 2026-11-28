# RouteSync API & WebSocket reference

Derived from the Spring Boot source (controllers, DTOs, `SecurityConfig`, `StompAuthChannelInterceptor`).
Base URL: `http://<host>:5000` (`server.port=5000`). JSON everywhere. JWT in `Authorization: Bearer <accessToken>`.

> **How to read the "Roles" column.** It comes from `@PreAuthorize` on the controller. `SecurityConfig` adds URL rules on top
> (`/api/v1/admin/**` ADMIN; `/api/v1/users`, `/users/email/**`, `/users/phone/**`, `/users/*` ADMIN; `/api/v1/users/me` any signed-in user;
> `/api/v1/auth/**`, `/ws/**` public; everything else must be authenticated). "any authenticated" therefore does **not** mean "any role" for `/users/*`.

## 1. Authentication (email OTP)
1. `POST /api/v1/auth/otp/email/send` `{ "email": "you@example.com" }` -> a 6-digit code is emailed (SMTP).
2. `POST /api/v1/auth/otp/email/verify` `{ "email": "...", "otp": "123456" }` -> `{ accessToken, refreshToken, userId, role, fullName, email, ... }`.
   First login auto-creates the user with role **PASSENGER**. DRIVER/ADMIN must be assigned in the database (see SETUP.md).
3. `POST /api/v1/auth/refresh` `{ "refreshToken": "..." }` -> new token pair. Access token lifetime 4 h, refresh 7 days.
4. `POST /api/v1/auth/logout` `{ "refreshToken": "..." }`.
(The phone-OTP endpoints `/otp/send` + `/otp/verify` also exist. **`/otp/send` used to return the OTP in its response, which allowed account takeover; that is fixed in this delivery.**)

## 2. REST endpoints (generated from source)
| Method | Path | Roles | Controller |
|---|---|---|---|
| `POST` | `/api/v1/admin` | ADMIN | AdminStopController |
| `GET` | `/api/v1/admin/routes` | ADMIN | AdminRouteController |
| `POST` | `/api/v1/admin/routes` | ADMIN | AdminRouteController |
| `PUT` | `/api/v1/admin/routes/{routeId}` | ADMIN | AdminRouteController |
| `PATCH` | `/api/v1/admin/routes/{routeId}/deactivate` | ADMIN | AdminRouteController |
| `POST` | `/api/v1/admin/routes/{routeId}/stops` | ADMIN | AdminStopController |
| `PUT` | `/api/v1/admin/stops/{stopId}` | ADMIN | AdminStopController |
| `PATCH` | `/api/v1/admin/stops/{stopId}/deactivate` | ADMIN | AdminStopController |
| `GET` | `/api/v1/admin/test` | ADMIN | AdminStopController |
| `GET` | `/api/v1/admin/trips` | ADMIN | AdminTripController |
| `POST` | `/api/v1/admin/trips` | ADMIN | AdminTripController |
| `GET` | `/api/v1/admin/trips/bus/{busId}` | ADMIN | AdminTripController |
| `GET` | `/api/v1/admin/trips/driver/{driverId}` | ADMIN | AdminTripController |
| `GET` | `/api/v1/admin/trips/route/{routeId}` | ADMIN | AdminTripController |
| `GET` | `/api/v1/admin/trips/{tripId}` | ADMIN | AdminTripController |
| `PUT` | `/api/v1/admin/trips/{tripId}` | ADMIN | AdminTripController |
| `PATCH` | `/api/v1/admin/trips/{tripId}/cancel` | ADMIN | AdminTripController |
| `PATCH` | `/api/v1/admin/trips/{tripId}/complete` | ADMIN | AdminTripController |
| `PATCH` | `/api/v1/admin/trips/{tripId}/deactivate` | ADMIN | AdminTripController |
| `PATCH` | `/api/v1/admin/trips/{tripId}/start` | ADMIN | AdminTripController |
| `PUT` | `/api/v1/admin/{id}` | ADMIN | AdminStopController |
| `DELETE` | `/api/v1/admin/{id}` | ADMIN | AdminStopController |
| `POST` | `/api/v1/auth/google` | public | AuthController |
| `POST` | `/api/v1/auth/logout` | public | AuthController |
| `POST` | `/api/v1/auth/otp/email/send` | public | OtpController |
| `POST` | `/api/v1/auth/otp/email/verify` | public | OtpController |
| `POST` | `/api/v1/auth/otp/send` | public | OtpController |
| `POST` | `/api/v1/auth/otp/verify` | public | AuthController |
| `POST` | `/api/v1/auth/refresh` | public | AuthController |
| `GET` | `/api/v1/buses` | PASSENGER, DRIVER, ADMIN | BusController |
| `POST` | `/api/v1/buses` | ADMIN | BusController |
| `GET` | `/api/v1/buses/{id}` | PASSENGER, DRIVER, ADMIN | BusController |
| `PUT` | `/api/v1/buses/{id}` | ADMIN | BusController |
| `DELETE` | `/api/v1/buses/{id}` | ADMIN | BusController |
| `GET` | `/api/v1/driver/trips` | DRIVER | DriverTripController |
| `GET` | `/api/v1/driver/trips/{tripId}` | DRIVER | DriverTripController |
| `PATCH` | `/api/v1/driver/trips/{tripId}/cancel` | DRIVER | DriverTripController |
| `PATCH` | `/api/v1/driver/trips/{tripId}/complete` | DRIVER | DriverTripController |
| `PATCH` | `/api/v1/driver/trips/{tripId}/location` | DRIVER | DriverLocationController |
| `GET` | `/api/v1/driver/trips/{tripId}/location/history` | DRIVER | DriverLocationController |
| `GET` | `/api/v1/driver/trips/{tripId}/location/latest` | DRIVER | DriverLocationController |
| `PATCH` | `/api/v1/driver/trips/{tripId}/start` | DRIVER | DriverTripController |
| `GET` | `/api/v1/drivers` | ADMIN | DriverController |
| `GET` | `/api/v1/drivers/user/{userId}` | ADMIN, DRIVER | DriverController |
| `GET` | `/api/v1/drivers/{id}` | ADMIN, DRIVER | DriverController |
| `GET` | `/api/v1/passenger/trips` | PASSENGER | PassengerTripController |
| `GET` | `/api/v1/passenger/trips/route/{routeId}` | PASSENGER | PassengerTripController |
| `GET` | `/api/v1/passenger/trips/{tripId}` | PASSENGER | PassengerTripController |
| `GET` | `/api/v1/passenger/trips/{tripId}/eta` | PASSENGER | PassengerEtaController |
| `GET` | `/api/v1/passenger/trips/{tripId}/tracking` | PASSENGER | PassengerTripController |
| `GET` | `/api/v1/routes/active` | any authenticated | RouteController |
| `GET` | `/api/v1/routes/search` | any authenticated | RouteController |
| `GET` | `/api/v1/routes/{routeId}` | any authenticated | RouteController |
| `GET` | `/api/v1/routes/{routeId}/stops` | any authenticated | StopController |
| `GET` | `/api/v1/routes/{routeId}/stops/active` | any authenticated | StopController |
| `GET` | `/api/v1/stops/{stopId}` | any authenticated | StopController |
| `GET` | `/api/v1/users` | any authenticated | UserController |
| `POST` | `/api/v1/users` | any authenticated | UserController |
| `GET` | `/api/v1/users/email/{email}` | any authenticated | UserController |
| `GET` | `/api/v1/users/me` | any authenticated | UserController |
| `PUT` | `/api/v1/users/me` | any authenticated | UserController |
| `DELETE` | `/api/v1/users/me` | any authenticated | UserController |
| `GET` | `/api/v1/users/phone/{phoneNumber}` | any authenticated | UserController |
| `GET` | `/api/v1/users/{id}` | any authenticated | UserController |
| `PUT` | `/api/v1/users/{id}` | any authenticated | UserController |
| `DELETE` | `/api/v1/users/{id}` | any authenticated | UserController |
| `GET` | `api/v1/admin/test` | any authenticated | TestController |
| `GET` | `api/v1/driver/test` | any authenticated | TestController |
| `GET` | `api/v1/public/test` | any authenticated | TestController |

Notes: `AdminStopController` also maps `POST /api/v1/admin` and `PUT|DELETE /api/v1/admin/{id}` (looks like leftover duplicate mappings); the app does not use them.

### Error format
`{ "timestamp", "status", "error", "message", "path" }` (400 validation / bad state, 401 no/invalid token, 403 wrong role or not your trip, 404 missing).

## 3. Key payloads
**Driver GPS** (`UpdateTripLocationRequest`): `{ latitude [-90,90] max 6 decimals, longitude [-180,180] max 6 decimals, speed (km/h) >= 0, heading [0,360), accuracy (m) >= 0 }`.
The trip must be `IN_PROGRESS` and owned by the driver. Values with more than 6 decimals are rejected by Bean Validation (`@Digits`), so the app rounds to 6.

**Live message** (`/topic/trips/{tripId}/location`): `{ tripId, busId, busNumber, routeId, routeCode, latitude, longitude, speed, heading, accuracy, recordedAt }`.
`recordedAt` is a server `LocalDateTime` **without timezone**; the app therefore measures freshness from its own receive time.

**Snapshot** (`GET /passenger/trips/{id}/tracking`): `{ tripId, status, busId, busNumber, routeId, routeCode, latitude, longitude, speed, heading, accuracy, lastLocationUpdate, locationAvailable, locationFresh }`.
`locationFresh` = last point is <= `routesync.tracking.location-freshness-seconds` (30) old.

**ETA** (`GET /passenger/trips/{id}/eta?stopId=`): `{ distanceKm, etaMinutes, estimatedArrivalAt, locationAvailable, locationFresh, calculationMethod, message }`; when no estimate is possible the numbers are null and `message` says why.

## 4. WebSocket / STOMP
| Item | Value |
|---|---|
| Endpoint | `ws://<host>:5000/ws` (raw WebSocket, **no SockJS**) |
| Auth | STOMP `CONNECT` header `Authorization: Bearer <accessToken>`; invalid/expired token -> `ERROR` frame + close |
| Heartbeat | 10 s / 10 s (client) |
| Subscribe `/topic/trips/{tripId}/location` | PASSENGER, ADMIN (any trip); DRIVER (own trip only) |
| Subscribe `/user/queue/location-ack` | the sender receives an ack when a GPS point was persisted |
| Subscribe `/user/queue/errors` | `{ code, message, destination, timestamp }` for rejected publishes (validation, trip not IN_PROGRESS) |
| Send `/app/trips/{tripId}/location` | **DRIVER only**, own trip, body = Driver GPS payload |
| Replay | none. A client that was offline must re-fetch the REST snapshot after reconnecting (the app does this) |

Authorization failures on SUBSCRIBE/SEND make Spring send an `ERROR` frame and close the socket; the app counts that as a failed attempt and stops retrying after 8 (explicit "Retry" button).
