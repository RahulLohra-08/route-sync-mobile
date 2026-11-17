import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { RecommendationCard } from "@/components/cards/RecommendationCard";
import { RouteCard } from "@/components/cards/RouteCard";
import { StopRow } from "@/components/cards/StopRow";
import { AppHeader } from "@/components/common/AppHeader";
import AppText from "@/components/common/AppText";
import { PrimaryButton, SecondaryButton } from "@/components/common/PrimaryButton";
import { SearchBar } from "@/components/common/SearchBar";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { OccupancyIndicator } from "@/components/tracking/OccupancyIndicator";
import { STATE_META } from "@/features/buses/busStatus";
import { useBusDirectory } from "@/features/buses/useBusDirectory";
import { useRecentSearches } from "@/features/explore/useRecentSearches";
import { usePassengerLocation } from "@/features/location/usePassengerLocation";
import { recommendBuses } from "@/features/recommend/recommend.logic";
import { formatDistance, haversineKm } from "@/features/routes/geo";
import { nearestStops } from "@/features/stops/stopIndex.logic";
import { useStopIndex } from "@/features/stops/useStopIndex";
import { delayLabel, startDelayMinutes } from "@/features/trips/trip.metrics";
import { useNow } from "@/hooks/useNow";
import { useAppSelector } from "@/store/hooks";
import { colors, radius, spacing } from "@/theme";
import { getGreeting } from "@/utils/date";

const goTrip = (id: string) => router.push(`/(passenger)/bus/${id}` as never);
const goRoute = (id: string) => router.push(`/(passenger)/route/${id}` as never);
const goExplore = (q?: string) => router.push((q ? `/(passenger)/(tabs)/explore?q=${encodeURIComponent(q)}` : "/(passenger)/(tabs)/explore") as never);

export default function PassengerHome() {
  const now = useNow();
  const firstName = useAppSelector((s) => s.auth.user?.fullName)?.split(" ")[0];
  const dir = useBusDirectory();
  const idx = useStopIndex();
  const loc = useLocationSafe();
  const recents = useRecentSearches();

  const featured = useMemo(() => dir.entries.find((e) => e.state === "live") ?? dir.entries.find((e) => e.state === "boarding") ?? null, [dir.entries]);
  const recos = useMemo(() => recommendBuses({ entries: dir.entries, destination: "", stopsByRoute: idx.stopsByRoute }).slice(0, 2), [dir.entries, idx.stopsByRoute]);

  const nearbyBuses = useMemo(() => {
    if (!loc.position) return [];
    return dir.entries
      .filter((e) => e.state === "live" && e.trip?.currentLatitude != null && e.trip?.currentLongitude != null)
      .map((e) => ({ e, km: haversineKm(loc.position!, { latitude: e.trip!.currentLatitude!, longitude: e.trip!.currentLongitude! }) }))
      .sort((a, b) => a.km - b.km).slice(0, 3);
  }, [dir.entries, loc.position]);
  const nearbyStops = useMemo(() => (loc.position ? nearestStops(idx.stops, loc.position, 4) : []), [idx.stops, loc.position]);

  const refresh = async () => { await Promise.all([dir.refresh(), idx.reload(), loc.refresh()]); };
  const failed = !!dir.error && dir.entries.length === 0;

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={dir.refreshing} onRefresh={refresh} />}>
        <AppHeader title="Where to today?" subtitle={`${getGreeting(now)}${firstName ? `, ${firstName}` : ""}`}>
          <SearchBar onPress={() => goExplore()} placeholder="Search a bus, route, destination or stop" />
          {recents.recent.length > 0 && (
            <View style={styles.chips}>
              {recents.recent.slice(0, 3).map((r) => (
                <Pressable key={r} onPress={() => goExplore(r)} accessibilityRole="button" accessibilityLabel={`Search ${r}`} style={styles.chip}>
                  <AppText variant="caption" style={styles.chipText}>{r}</AppText>
                </Pressable>
              ))}
            </View>
          )}
        </AppHeader>

        <View style={styles.body}>
          <LocationBanner loc={loc} />

          {dir.loading && dir.entries.length === 0 ? (
            <><Skeleton height={150} radius={22} /><Skeleton height={100} radius={22} /></>
          ) : failed ? (
            <ErrorState message={dir.error ?? "Could not load buses."} onRetry={refresh} />
          ) : (
            <>
              <Section title="Active bus">
                {featured && featured.trip ? (
                  <View style={styles.active}>
                    <View style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <AppText variant="h2">{featured.bus.busNumber}</AppText>
                        <AppText variant="caption" style={styles.muted} numberOfLines={1}>{featured.route?.routeCode} · {featured.route?.startLocation} → {featured.route?.endLocation}</AppText>
                      </View>
                      <View style={[styles.pill, { backgroundColor: STATE_META[featured.state].bg }]}>
                        <AppText variant="caption" style={{ color: STATE_META[featured.state].color, fontWeight: "700" }}>{STATE_META[featured.state].label}</AppText>
                      </View>
                    </View>
                    <DelayChip minutes={startDelayMinutes(featured.trip)} />
                    <OccupancyIndicator occupied={featured.trip.currentOccupancy} total={featured.trip.totalSeats} />
                    <PrimaryButton title="Track live" onPress={() => goTrip(featured.trip!.id)} accessibilityHint="Opens the live map for this bus" />
                  </View>
                ) : (
                  <View style={styles.empty}><Ionicons name="bus-outline" size={22} color="#64748B" /><AppText variant="caption" style={styles.muted}>No bus is running right now. Browse routes in Explore.</AppText></View>
                )}
              </Section>

              <Section title="Nearby buses" note="Straight-line distance from you to each live bus">
                {!loc.position ? <AppText variant="caption" style={styles.muted}>Turn on location to see buses near you.</AppText>
                  : nearbyBuses.length === 0 ? <AppText variant="caption" style={styles.muted}>No live bus with a GPS position yet.</AppText>
                  : nearbyBuses.map(({ e, km }) => (
                    <Pressable key={e.bus.id} onPress={() => goTrip(e.trip!.id)} accessibilityRole="button" accessibilityLabel={`Bus ${e.bus.busNumber}, ${formatDistance(km)} away`} style={styles.nearRow}>
                      <View style={styles.nearIcon}><Ionicons name="bus" size={18} color={colors.primary[700]} /></View>
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodyMedium">{e.bus.busNumber} · {e.route?.routeCode}</AppText>
                        <AppText variant="caption" style={styles.muted} numberOfLines={1}>→ {e.route?.endLocation}</AppText>
                      </View>
                      <AppText variant="caption" style={styles.dist}>{formatDistance(km)}</AppText>
                    </Pressable>
                  ))}
              </Section>

              <Section title="Nearby stops" note="Built from route stops loaded on your phone">
                {!loc.position ? <AppText variant="caption" style={styles.muted}>Turn on location to see stops near you.</AppText>
                  : idx.loading && nearbyStops.length === 0 ? <Skeleton height={56} radius={16} />
                  : nearbyStops.length === 0 ? <AppText variant="caption" style={styles.muted}>No stops published yet.</AppText>
                  : nearbyStops.map((s) => <StopRow key={s.stop.id} item={s} distanceKm={s.distanceKm} onPress={() => s.route && goRoute(s.route.id)} />)}
              </Section>

              {recos.length > 0 && (
                <Section title="Recommended now" note="Baseline ranking on your phone from live data (seats, delay, status) - not a prediction">
                  {recos.map((rec, i) => <RecommendationCard key={rec.entry.bus.id} rec={rec} rank={i + 1} onPress={() => rec.entry.trip && goTrip(rec.entry.trip.id)} />)}
                </Section>
              )}

              {idx.routes.length > 0 && (
                <Section title="Routes" action={{ label: "See all", onPress: () => goExplore() }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
                    {idx.routes.slice(0, 8).map((r) => <RouteCard key={r.id} route={r} onPress={() => goRoute(r.id)} />)}
                  </ScrollView>
                </Section>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** usePassengerLocation never throws; wrapper keeps the screen free of permission plumbing. */
const useLocationSafe = usePassengerLocation;

function Section({ title, note, action, children }: { title: string; note?: string; action?: { label: string; onPress: () => void }; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <AppText variant="h3" accessibilityRole="header">{title}</AppText>
          {note ? <AppText variant="caption" style={styles.muted}>{note}</AppText> : null}
        </View>
        {action && <Pressable onPress={action.onPress} accessibilityRole="button" hitSlop={10}><AppText variant="caption" style={styles.link}>{action.label}</AppText></Pressable>}
      </View>
      {children}
    </View>
  );
}

function DelayChip({ minutes }: { minutes: number | null }) {
  const d = delayLabel(minutes);
  const tone = d.tone === "bad" ? { fg: "#DC2626", bg: "#FEF2F2" } : d.tone === "warn" ? { fg: "#B45309", bg: "#FEF3C7" } : d.tone === "ok" ? { fg: colors.primary[700], bg: colors.primary[50] } : { fg: "#475569", bg: "#F1F5F9" };
  return <View style={[styles.pill, { backgroundColor: tone.bg, alignSelf: "flex-start" }]} accessible accessibilityLabel={d.text}><AppText variant="caption" style={{ color: tone.fg, fontWeight: "700" }}>{d.text}</AppText></View>;
}

function LocationBanner({ loc }: { loc: ReturnType<typeof usePassengerLocation> }) {
  if (loc.permission === "granted") {
    return (
      <View style={styles.locOn} accessible accessibilityLabel="Location is on">
        <Ionicons name="locate" size={18} color={colors.primary[700]} />
        <AppText variant="caption" style={{ color: colors.primary[700], fontWeight: "700", flex: 1 }}>{loc.position ? "Using your current location" : loc.loading ? "Finding you..." : "Location on, waiting for a GPS fix"}</AppText>
        <Pressable onPress={() => void loc.refresh()} accessibilityRole="button" accessibilityLabel="Refresh my location" hitSlop={10}><Ionicons name="refresh" size={18} color={colors.primary[700]} /></Pressable>
      </View>
    );
  }
  if (loc.permission === "unknown") return null;
  const blocked = loc.permission === "blocked";
  const off = loc.permission === "services-off";
  return (
    <View style={styles.locCard}>
      <AppText variant="bodyMedium">See buses and stops near you</AppText>
      <AppText variant="caption" style={styles.muted}>{off ? "Device location is switched off." : blocked ? "Location is blocked for RouteSync in system settings." : "RouteSync uses your location only on this screen, to sort nearby buses and stops. It is never sent to the server."}</AppText>
      {blocked || off ? <SecondaryButton title={off ? "Open location settings" : "Open Settings"} onPress={() => void Linking.openSettings()} />
        : <PrimaryButton title="Allow location" onPress={() => void loc.request()} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background.secondary },
  content: { paddingBottom: spacing.xxxl },
  body: { padding: spacing.xl, gap: spacing.xl },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.2)" },
  chipText: { color: "#FFFFFF", fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  active: { backgroundColor: "#FFFFFF", borderRadius: radius.xxl, borderWidth: 1, borderColor: colors.border.light, padding: spacing.lg, gap: spacing.md },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  empty: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light },
  nearRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, padding: spacing.md, backgroundColor: "#FFFFFF", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.light },
  nearIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary[50], alignItems: "center", justifyContent: "center" },
  dist: { color: colors.primary[700], fontWeight: "700" },
  locOn: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.primary[50] },
  locCard: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light },
  muted: { color: "#64748B" },
  link: { color: colors.primary[700], fontWeight: "700" },
});
