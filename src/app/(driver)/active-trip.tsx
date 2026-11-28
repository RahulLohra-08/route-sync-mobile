import { router } from "expo-router";
import { useEffect } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { AppHeader } from "@/components/common/AppHeader";
import AppText from "@/components/common/AppText";
import { PrimaryButton } from "@/components/common/PrimaryButton";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { GpsStatusIndicator, NetworkStatusIndicator } from "@/components/tracking/StatusIndicators";
import { useDriverSession } from "@/features/driver/DriverSessionProvider";
import { DriverTripCard } from "@/features/driver/components/DriverTripCard";
import { GpsStatusCard } from "@/features/driver/components/GpsStatusCard";
import { OccupancyEditor } from "@/features/driver/components/OccupancyEditor";
import { gpsIndicatorState } from "@/features/driver/driver.logic";
import { RouteStops } from "@/features/routes/RouteStops";
import { useRouteStops } from "@/features/routes/useRouteStops";
import { DriverPositionMap } from "@/features/tracking/components/DriverPositionMap";
import { formatAgo } from "@/features/tracking/tracking.logic";
import { onRoadMinutes } from "@/features/trips/trip.metrics";
import { useNow } from "@/hooks/useNow";
import { colors, radius, spacing } from "@/theme";

/** Server trip data (incl. lastLocationUpdate) is re-read this often so "trip time" stays current. */
const POLL_MS = 30_000;

/** The driver's operational screen for the trip that is running (or about to). */
export default function ActiveTrip() {
  const s = useDriverSession();
  const now = useNow(5_000);
  const trip = s.activeTrip ?? s.nextTrip;
  const { stops } = useRouteStops(trip?.routeId);
  const g = s.gps;
  const fix = g.lastFix;
  const refresh = s.refresh;

  useEffect(() => {
    if (!s.activeTrip) return;
    const id = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(id);
  }, [s.activeTrip?.id, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/(driver)/(tabs)" as never));

  if (!trip) {
    return (
      <View style={styles.root}>
        <AppHeader title="Active trip" onBack={goBack} />
        <View style={styles.body}>
          {s.loading ? <Skeleton height={200} radius={20} /> : (
            <>
              <EmptyState icon="bus-outline" title="No trip to run" message="Assigned trips appear in the Trips tab." />
              <PrimaryButton title="See my trips" onPress={() => router.replace("/(driver)/(tabs)/trips" as never)} />
            </>
          )}
        </View>
      </View>
    );
  }

  const running = !!s.activeTrip;
  const minutes = onRoadMinutes(trip.actualStartTime, trip.lastLocationUpdate);

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={s.refreshing} onRefresh={s.refresh} />}>
        <AppHeader title={running ? "Trip in progress" : "Trip details"} subtitle={`${trip.busNumber} · ${trip.routeCode}`} onBack={goBack}>
          <View style={styles.pills}>
            <GpsStatusIndicator state={gpsIndicatorState({ tripRunning: running, phase: g.phase, permission: g.permission, problem: g.problem, unconfirmed: g.unconfirmed, lastConfirmedAt: g.lastConfirmedAt })} />
            <NetworkStatusIndicator connection={g.connection} />
          </View>
        </AppHeader>

        <View style={styles.body}>
          {s.actionError && <AppText variant="bodyMedium" style={styles.error} accessibilityRole="alert">{s.actionError}</AppText>}

          {running && (
            <View style={styles.map}>
              <DriverPositionMap latitude={fix?.coords.latitude ?? null} longitude={fix?.coords.longitude ?? null} accuracy={fix?.coords.accuracy ?? null} />
              {!fix && <View style={styles.mapNote}><AppText variant="caption">Waiting for your first GPS fix...</AppText></View>}
            </View>
          )}

          {running && (
            <View style={styles.stats}>
              <Stat label="Trip time" value={minutes === null ? "--" : `${Math.floor(minutes / 60) > 0 ? `${Math.floor(minutes / 60)} h ` : ""}${minutes % 60} min`} hint="as of last GPS point" />
              <Stat label="Last confirmed" value={g.lastConfirmedAt ? formatAgo(g.lastConfirmedAt, now.getTime()) : "Not yet"} hint={g.lastTransport === "ws" ? "live link" : g.lastTransport === "rest" ? "backup (HTTP)" : undefined} />
              <Stat label="Speed" value={fix?.coords.speed != null && fix.coords.speed >= 0 ? `${Math.round(fix.coords.speed * 3.6)} km/h` : "--"} />
              <Stat label="GPS accuracy" value={fix?.coords.accuracy != null ? `±${Math.round(fix.coords.accuracy)} m` : "--"} />
            </View>
          )}

          <DriverTripCard trip={trip} />
          {running && <GpsStatusCard gps={g} tripRunning now={now.getTime()} />}
          <OccupancyEditor trip={trip} />

          <View style={styles.card}>
            <AppText variant="h3">Route stops</AppText>
            {stops === null ? <Skeleton height={120} radius={16} />
              : stops.length === 0 ? <AppText variant="caption" style={styles.muted}>No stops are published for this route yet. Ask dispatch to add them.</AppText>
              : <RouteStops stops={stops} tripRunning={running} busPosition={fix ? { latitude: fix.coords.latitude, longitude: fix.coords.longitude } : null} />}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ""}`}>
      <AppText variant="caption" style={styles.muted}>{label}</AppText>
      <AppText variant="bodyMedium">{value}</AppText>
      {hint ? <AppText variant="caption" style={styles.muted}>{hint}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background.secondary },
  content: { paddingBottom: spacing.xxxl },
  body: { padding: spacing.xl, gap: spacing.lg },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  map: { height: 240, borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.background.tertiary },
  mapNote: { position: "absolute", bottom: 10, alignSelf: "center", backgroundColor: "#FFFFFF", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  stat: { flexGrow: 1, flexBasis: "47%", padding: spacing.md, borderRadius: radius.lg, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light, gap: 2 },
  card: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light, gap: spacing.md },
  muted: { color: "#64748B" },
  error: { color: colors.status.error },
});
