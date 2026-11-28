# Troubleshooting

## Driver card: red "Server rejected your location - Could not process GPS update"
That text is the backend's **catch-all** (`INTERNAL_ERROR`): the server threw an unexpected exception for the GPS message.
Validation, wrong-state and not-found errors all have their own specific messages, so this is not bad data.
1. Look at the **backend console** at the moment it appears: `Unexpected WebSocket error` + a stack trace. The cause identified in this project is
   `AuthenticationCredentialsNotFoundException` (STOMP handler has no SecurityContext) - fixed by `backend-fix/` (apply and restart the backend).
2. Until the backend is fixed the app **automatically switches to the REST endpoint** for 2 minutes at a time and re-sends the position, so passengers still see the bus.
   The card then shows "Sent via: Backup (HTTP)" and turns green once the server confirms.
3. If it stays red with the backup too, the message now comes from the HTTP response (real status/message). Typical: "GPS location can only be updated for an IN_PROGRESS trip" (start the trip first), 403 (not your trip).

## "Background sharing" / yellow warning "Background location is limited in Expo Go"
Expo Go cannot run background location on Android. The app now detects Expo Go, never calls those APIs there and says
"Background sharing needs the installed RouteSync app". For background tracking build a development build: `npx expo run:android` (docs/SETUP.md).
In Expo Go, keep the app open and the screen on while driving.

## Map shows grey with "map tiles failed"
The map (key-free tiles) probes the server and tells you why: e.g. `HTTP 403 - API key missing/invalid` or `HTTP 404 - check the URL format` for a custom provider,
or `cannot reach the tile server` if the phone has no internet route (common when the phone is on a PC hotspot/LAN without internet - turn Wi-Fi off to use mobile data, or use a Wi-Fi that has internet).
It then switches automatically: your `EXPO_PUBLIC_TILE_URL` -> OpenStreetMap -> CARTO. Open the tracking sheet -> **Connection details** to see the active source.
MapTiler raster URL form: `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=YOUR_KEY` (must include `256/` and the three placeholders).
After editing `.env` restart Metro with `npx expo start -c` (EXPO_PUBLIC_* values are baked in at bundle time).

## "No stops published for this route"
Not an error: the route has no stops yet. Add them as ADMIN: `POST /api/v1/admin/routes/{routeId}/stops` (docs/API.md). Without stops the passenger screen can't show an arrival estimate.
