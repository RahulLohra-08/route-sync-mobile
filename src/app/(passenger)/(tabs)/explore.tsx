import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { RecommendationCard } from "@/components/cards/RecommendationCard";
import { RouteListItem } from "@/components/cards/RouteListItem";
import { StopRow } from "@/components/cards/StopRow";
import { AppHeader } from "@/components/common/AppHeader";
import AppText from "@/components/common/AppText";
import { FilterChips, type ChipOption } from "@/components/common/FilterChips";
import { SearchBar } from "@/components/common/SearchBar";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { BusCard } from "@/features/buses/BusCard";
import type { BusEntry } from "@/features/buses/busStatus";
import { useBusDirectory } from "@/features/buses/useBusDirectory";
import { norm, searchAll, suggest, type IndexedStop } from "@/features/explore/search.logic";
import { useRecentSearches } from "@/features/explore/useRecentSearches";
import type { RouteResponse } from "@/features/passenger/passenger.types";
import { recommendBuses, type Recommendation } from "@/features/recommend/recommend.logic";
import { useStopIndex } from "@/features/stops/useStopIndex";
import { colors, radius, spacing } from "@/theme";

type Scope = "ALL" | "BUSES" | "ROUTES" | "STOPS";
type Row =
  | { k: "title"; id: string; text: string; note?: string }
  | { k: "reco"; id: string; rec: Recommendation; rank: number }
  | { k: "bus"; id: string; entry: BusEntry }
  | { k: "route"; id: string; route: RouteResponse }
  | { k: "stop"; id: string; item: IndexedStop };

const goTrip = (tripId: string) => router.push(`/(passenger)/bus/${tripId}` as never);
const goRoute = (id: string) => router.push(`/(passenger)/route/${id}` as never);

/** Search + discover: buses, routes and stops from real backend data, with a labelled baseline recommendation. */
export default function Explore() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(params.q ?? "");
  const [scope, setScope] = useState<Scope>("ALL");
  const dir = useBusDirectory();
  const idx = useStopIndex();
  const recents = useRecentSearches();

  useEffect(() => { if (typeof params.q === "string") setQuery(params.q); }, [params.q]);

  const data = useMemo(() => ({ buses: dir.entries, routes: idx.routes, stops: idx.stops }), [dir.entries, idx.routes, idx.stops]);
  const q = norm(query);
  const results = useMemo(() => searchAll(query, data), [query, data]);
  const suggestions = useMemo(() => suggest(query, data), [query, data]);
  const recos = useMemo(
    () => recommendBuses({ entries: dir.entries, destination: query, stopsByRoute: idx.stopsByRoute }).slice(0, 3),
    [dir.entries, query, idx.stopsByRoute],
  );

  const remember = useCallback(() => recents.add(query), [recents, query]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const show = (s: Scope) => scope === "ALL" || scope === s;
    if (!q) {
      if (scope === "ALL") {
        if (recos.length) {
          out.push({ k: "title", id: "t-reco", text: "Running now", note: "Baseline ranking on your phone from live backend data - not a prediction" });
          recos.forEach((rec, i) => out.push({ k: "reco", id: `reco-${rec.entry.bus.id}`, rec, rank: i + 1 }));
        }
      }
      if (show("ROUTES")) { out.push({ k: "title", id: "t-routes", text: `Routes (${idx.routes.length})` }); idx.routes.forEach((r) => out.push({ k: "route", id: `r-${r.id}`, route: r })); }
      if (show("BUSES")) { out.push({ k: "title", id: "t-buses", text: `Buses (${dir.entries.length})` }); dir.entries.forEach((e) => out.push({ k: "bus", id: `b-${e.bus.id}`, entry: e })); }
      return out;
    }
    if (scope === "ALL" && recos.length) {
      out.push({ k: "title", id: "t-reco", text: `Recommended for "${query.trim()}"`, note: "Baseline ranking on your phone from live backend data - not a prediction" });
      recos.forEach((rec, i) => out.push({ k: "reco", id: `reco-${rec.entry.bus.id}`, rec, rank: i + 1 }));
    }
    if (show("BUSES") && results.buses.length) { out.push({ k: "title", id: "t-buses", text: `Buses (${results.buses.length})` }); results.buses.slice(0, 20).forEach((h) => out.push({ k: "bus", id: `b-${h.item.bus.id}`, entry: h.item })); }
    if (show("ROUTES") && results.routes.length) { out.push({ k: "title", id: "t-routes", text: `Routes (${results.routes.length})` }); results.routes.slice(0, 20).forEach((h) => out.push({ k: "route", id: `r-${h.item.id}`, route: h.item })); }
    if (show("STOPS") && results.stops.length) { out.push({ k: "title", id: "t-stops", text: `Stops (${results.stops.length})` }); results.stops.slice(0, 20).forEach((h) => out.push({ k: "stop", id: `s-${h.item.stop.id}`, item: h.item })); }
    return out;
  }, [q, scope, recos, results, idx.routes, dir.entries]);

  const counts = q ? { ALL: results.buses.length + results.routes.length + results.stops.length, BUSES: results.buses.length, ROUTES: results.routes.length, STOPS: results.stops.length }
    : { ALL: dir.entries.length + idx.routes.length, BUSES: dir.entries.length, ROUTES: idx.routes.length, STOPS: idx.stops.length };
  const chips: ChipOption<Scope>[] = [
    { key: "ALL", label: "All", count: counts.ALL }, { key: "BUSES", label: "Buses", count: counts.BUSES },
    { key: "ROUTES", label: "Routes", count: counts.ROUTES }, { key: "STOPS", label: "Stops", count: counts.STOPS },
  ];

  const loading = (dir.loading || idx.loading) && rows.length === 0;
  const failed = !!dir.error && !!idx.error && dir.entries.length === 0 && idx.routes.length === 0;
  const refresh = async () => { await Promise.all([dir.refresh(), idx.reload()]); };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root}>
      <AppHeader title="Explore" subtitle="Find a bus, route or stop">
        <SearchBar value={query} onChangeText={setQuery} onSubmitEditing={remember} placeholder="Bus number, route, destination or stop" />
        {suggestions.length > 0 && (
          <View style={styles.chips} accessibilityLabel="Suggestions">
            {suggestions.map((s) => (
              <Pressable key={s} onPress={() => { setQuery(s); recents.add(s); }} accessibilityRole="button" accessibilityLabel={`Search ${s}`} style={styles.chip}>
                <AppText variant="caption" style={styles.chipText}>{s}</AppText>
              </Pressable>
            ))}
          </View>
        )}
      </AppHeader>

      <View style={styles.body}>
        <FilterChips options={chips} value={scope} onChange={setScope} />
        {!q && recents.recent.length > 0 && (
          <View style={styles.recentBox}>
            <View style={styles.recentHead}>
              <AppText variant="caption" style={styles.muted}>RECENT SEARCHES</AppText>
              <Pressable onPress={recents.clear} accessibilityRole="button" accessibilityLabel="Clear recent searches" hitSlop={10}><AppText variant="caption" style={styles.clear}>Clear</AppText></Pressable>
            </View>
            <View style={styles.chips}>
              {recents.recent.map((r) => (
                <Pressable key={r} onPress={() => setQuery(r)} accessibilityRole="button" accessibilityLabel={`Search ${r} again`} style={styles.recentChip}>
                  <Ionicons name="time-outline" size={14} color="#64748B" /><AppText variant="caption" style={styles.recentText}>{r}</AppText>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {loading ? (
          <View style={{ gap: spacing.md, paddingTop: spacing.lg }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={96} radius={20} />)}</View>
        ) : failed ? (
          <ErrorState message={dir.error ?? "Could not load data."} onRetry={refresh} />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(r) => r.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={dir.refreshing} onRefresh={refresh} />}
            ListEmptyComponent={
              <EmptyState icon="search-outline" title={q ? `No results for "${query.trim()}"` : "Nothing to show yet"}
                message={q ? "Check the spelling, or try a bus number, a route name or a stop." : "Routes and buses appear here once they exist. Pull down to refresh."} />
            }
            renderItem={({ item }) => {
              switch (item.k) {
                case "title": return (
                  <View style={styles.title}><AppText variant="h3">{item.text}</AppText>{item.note ? <AppText variant="caption" style={styles.muted}>{item.note}</AppText> : null}</View>);
                case "reco": return <RecommendationCard rec={item.rec} rank={item.rank} onPress={() => { remember(); if (item.rec.entry.trip) goTrip(item.rec.entry.trip.id); }} />;
                case "bus": return <BusCard entry={item.entry} onTrack={(id) => { remember(); goTrip(id); }} />;
                case "route": return <RouteListItem route={item.route} onPress={() => { remember(); goRoute(item.route.id); }} />;
                case "stop": return <StopRow item={item.item} onPress={() => { remember(); if (item.item.route) goRoute(item.item.route.id); }} />;
              }
            }}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background.secondary },
  body: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.lg },
  list: { paddingTop: spacing.md, paddingBottom: spacing.xxxl, flexGrow: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.2)" },
  chipText: { color: "#FFFFFF", fontWeight: "600" },
  recentBox: { gap: spacing.sm, paddingTop: spacing.md },
  recentHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  recentChip: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light },
  recentText: { color: "#334155" },
  clear: { color: colors.primary[700], fontWeight: "700" },
  title: { paddingTop: spacing.md, paddingBottom: spacing.sm, gap: 2 },
  muted: { color: "#64748B" },
});
