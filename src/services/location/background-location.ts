// src/services/location/background-location.ts
//
// Background GPS for drivers (Android foreground service / iOS background
// location). Requires a DEVELOPMENT or PRODUCTION build - it does NOT work in
// Expo Go - plus the native config in app.config.ts and a prebuild.
//
// Design rules:
//  * The task is defined at module scope and this module is imported from the
//    root layout, so it is registered even when Android relaunches the JS
//    runtime headlessly for a location event.
//  * The FOREGROUND hook (useDriverLocationBroadcaster) already sends over STOMP
//    while the app is on screen. To avoid duplicate points, this task sends
//    nothing while AppState is "active".
//  * It sends via REST (PATCH /driver/trips/{id}/location): a STOMP socket is
//    not reliable in a headless/backgrounded JS context.
//  * Android 12+ forbids STARTING a foreground service from the background, so
//    startBackgroundSharing() must be called while the app is visible (the hook
//    does this when the trip begins).
import { isAxiosError } from "axios";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import { AppState } from "react-native";
import { driverApi } from "@/features/driver/driver.api";
import { buildGpsPayload } from "@/features/tracking/tracking.logic";

/**
 * Expo Go cannot run background location on Android (and only partly on the iOS
 * simulator). Calling the background APIs there just logs a warning, so we never
 * call them: the UI then honestly says "needs the installed app".
 */
export const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const BACKGROUND_LOCATION_TASK = "routesync-background-location";
const TRIP_KEY = "routesync.bg.tripId";

export type BackgroundPermission = "granted" | "denied" | "blocked";

if (!IS_EXPO_GO) TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(
  BACKGROUND_LOCATION_TASK,
  async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    // Foreground loop is already sending; don't double-publish.
    if (AppState.currentState === "active") return;

    const tripId = await SecureStore.getItemAsync(TRIP_KEY).catch(() => null);
    if (!tripId) {
      await stopBackgroundSharing(); // orphaned service: shut it down
      return;
    }

    const { coords } = data.locations[data.locations.length - 1];
    const payload = buildGpsPayload({
      latitude: coords.latitude,
      longitude: coords.longitude,
      speed: coords.speed,
      heading: coords.heading,
      accuracy: coords.accuracy,
    });
    if (!payload) return;

    try {
      await driverApi.updateLocation(tripId, payload);
    } catch (e) {
      // 400 (trip not IN_PROGRESS), 403 (not my trip), 404 (gone): sharing is
      // over for good - stop the service instead of retrying forever.
      if (isAxiosError(e) && [400, 403, 404].includes(e.response?.status ?? 0)) {
        await stopBackgroundSharing();
      }
      // Network errors: ignore; the next update retries.
    }
  },
);

/** False in Expo Go and on devices/builds without the native pieces. */
export async function isBackgroundTrackingSupported(): Promise<boolean> {
  if (IS_EXPO_GO) return false;
  try {
    return (
      (await TaskManager.isAvailableAsync()) &&
      (await Location.isBackgroundLocationAvailableAsync())
    );
  } catch {
    return false;
  }
}

const toPermission = (r: Location.LocationPermissionResponse): BackgroundPermission =>
  r.status === "granted" ? "granted" : r.canAskAgain ? "denied" : "blocked";

export async function getBackgroundPermission(): Promise<BackgroundPermission> {
  return toPermission(await Location.getBackgroundPermissionsAsync());
}

/**
 * Android 11+: this sends the user to a system settings page to choose
 * "Allow all the time"; the promise resolves when they come back.
 * Foreground permission must already be granted.
 */
export async function requestBackgroundPermission(): Promise<BackgroundPermission> {
  return toPermission(await Location.requestBackgroundPermissionsAsync());
}

export async function startBackgroundSharing(tripId: string): Promise<boolean> {
  if (IS_EXPO_GO) return false;
  await SecureStore.setItemAsync(TRIP_KEY, tripId);
  if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) return true;
  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 10_000, // Android: also fires while parked, keeping the bus "fresh"
    distanceInterval: 0,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "RouteSync trip in progress",
      notificationBody: "Sharing your bus location with passengers.",
      notificationColor: "#059669",
    },
  });
  return true;
}

export async function stopBackgroundSharing(): Promise<void> {
  await SecureStore.deleteItemAsync(TRIP_KEY).catch(() => undefined);
  if (IS_EXPO_GO) return; // nothing was ever started; don't trigger Expo Go's warning
  try {
    if (await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    }
  } catch {
    /* already stopped */
  }
}
