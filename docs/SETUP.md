# RouteSync setup (backend + database + mobile)

## 0. Prerequisites
| Tool | Version | Why |
|---|---|---|
| JDK | 21 | Spring Boot backend |
| Maven | 3.9+ (the repo has `mvnw.cmd` but no `.mvn/` folder or Unix `mvnw`, so install Maven or regenerate the wrapper with `mvn wrapper:wrapper`) | build |
| PostgreSQL | 14+ | persistence |
| Node.js | 22+ | mobile app, scripts |
| Android Studio / SDK + a phone or emulator | current | the app uses native modules, so **Expo Go is not enough** for background GPS |
| Google Cloud project with billing | - | Maps SDK for Android key |
| SMTP account (e.g. Gmail app password) | - | email-OTP login |
| Twilio (optional) | - | only for the legacy phone-OTP endpoints |

## 1. Database
```sql
-- psql -U postgres
CREATE USER routesync WITH PASSWORD 'choose-a-strong-password';
CREATE DATABASE routesync OWNER routesync;
```
The backend uses `spring.jpa.hibernate.ddl-auto=update`, so Hibernate creates the tables on first start. For production switch to a migration tool (Flyway) and set `ddl-auto=validate`.
The datasource URL is `jdbc:postgresql://localhost:5432/routesync`; set the username in `application.properties` (or `SPRING_DATASOURCE_USERNAME`) and the password through `DB_PASSWORD`.

## 2. Backend configuration (environment variables)
| Variable | Purpose |
|---|---|
| `DB_PASSWORD` | database password |
| `JWT_SECRET` | HS-signing secret; use 32+ random bytes, e.g. `openssl rand -base64 48` |
| `ROUTESYNC_MAIL_USERNAME`, `ROUTESYNC_MAIL_PASSWORD` | SMTP login used to email OTP codes |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | legacy phone OTP (can be dummy values if unused, but the property placeholders must resolve) |
| `SPRING_PROFILES_ACTIVE=dev` | loads `application-dev.properties` (mail host/port/TLS) |

PowerShell: `$env:JWT_SECRET="..."; $env:DB_PASSWORD="..."` - bash: `export JWT_SECRET=...`. See `docs/backend.env.example`.

Run: `mvn spring-boot:run` (listens on **:5000**). Check: `curl http://localhost:5000/api/v1/routes/active` should answer `401` (up, auth required).

## 3. Create your first Admin, Driver and Passenger
Users are created by logging in (email OTP) and always start as `PASSENGER`; the API cannot change roles.
1. Sign in once with each of the three emails (in the app, or `scripts/e2e-smoke.mjs` does it).
2. Promote in SQL:
```sql
UPDATE users SET role = 'ADMIN'  WHERE email = 'admin@example.com';
UPDATE users SET role = 'DRIVER' WHERE email = 'driver@example.com';
-- verify: SELECT email, role FROM users;   (column names: run \d users)
```
3. Sign out and in again so the JWT carries the new role.
4. As ADMIN create the driver profile, route, stops, bus and trip (`POST /api/v1/admin/drivers|routes|routes/{id}/stops`, `POST /api/v1/buses`, `POST /api/v1/admin/trips`). `scripts/e2e-smoke.mjs` does exactly this and is the quickest seed.

## 4. Mobile app
```bash
cd <mobile project>
npm install --legacy-peer-deps
cp .env.example .env
```
`.env` (git-ignored):
```
EXPO_PUBLIC_API_URL=http://<your-PC-LAN-IP>:5000     # emulator: http://10.0.2.2:5000
GOOGLE_MAPS_ANDROID_API_KEY=<key>                     # build-time only, see below
```
The WebSocket URL is derived from the API URL (`/ws`). Phone and PC must share a network; allow port 5000 in the firewall.

### Maps (default: no key needed)
Live tracking uses **OpenStreetMap tiles drawn inside the app** (`EXPO_PUBLIC_MAP_ENGINE=osm`, the default). It needs no Google account, billing, key or SHA-1,
and no native rebuild - save the change and reload Metro. Pan, pinch / double-tap / +- buttons to zoom, tap a stop pin to select it, "Recenter" returns to the bus.
* The free `tile.openstreetmap.org` server is for development and light use. For production set `EXPO_PUBLIC_TILE_URL` to a provider you have an agreement with (MapTiler, Stadia, Thunderforest, or your own tile server) and keep the attribution visible.
* If tiles cannot load (no internet / blocked server) the map shows a notice; tracking data keeps updating underneath. Open the sheet -> **Connection details** to see the API address, socket state, last error and age of the last GPS point.

### Optional: Google Maps engine
Set `EXPO_PUBLIC_MAP_ENGINE=google`, then:
1. Cloud Console -> enable billing -> enable **Maps SDK for Android** -> create an API key.
2. Restrict it: *Android apps* -> package `com.rahul_08.routesyncmobile` + SHA-1 (`cd android && ./gradlew signingReport`, `debug` variant for dev builds); API restriction = Maps SDK for Android.
3. `GOOGLE_MAPS_ANDROID_API_KEY=<key>` in `.env`, then `npx expo prebuild --clean && npx expo run:android`.
4. Never commit `.env` or share `android/`/APKs built with an unrestricted key - the key is readable in them. If a key was ever committed, **rotate it** in the Cloud Console.

### Native build (needed once, and after changing the key or plugins)
```bash
npx expo prebuild --clean     # regenerates android/ (back up hand edits first)
npx expo run:android          # dev build on a connected device/emulator
```
`app.config.ts` also enables the expo-location background/foreground-service options, which add `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_LOCATION`.
Publishing to Google Play with background location requires the Play Console location-permission declaration.

## 5. Lockfile note
`package-lock.json` pins packages to `registry.npmmirror.com`. That works on your machine but fails on networks that cannot reach the mirror; `npm install --no-package-lock` uses the default registry.
