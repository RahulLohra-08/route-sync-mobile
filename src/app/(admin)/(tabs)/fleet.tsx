import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import Screen from "@/components/common/Screen";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { STATE_META, buildBusEntries } from "@/features/buses/busStatus";
import { useAdminData } from "@/features/admin/useAdminData";
import { colors, radius, spacing } from "@/theme";

type Segment = "buses" | "routes";

/** Read-only fleet view. (Create/edit/deactivate exist on the API but aren't in the app yet.) */
export default function AdminFleet() {
  const d = useAdminData();
  const [segment, setSegment] = useState<Segment>("buses");

  const routesById = useMemo(() => new Map(d.routes.map((r) => [r.id, r])), [d.routes]);
  const entries = useMemo(() => buildBusEntries(d.buses, d.trips, routesById), [d.buses, d.trips, routesById]);
  const err = segment === "buses" ? d.errors.buses : d.errors.routes;

  return (
    <Screen>
      <AppText variant="h1" style={{ marginBottom: spacing.md }}>Fleet</AppText>
      <View style={styles.seg} accessibilityRole="tablist">
        {(["buses", "routes"] as const).map((s) => (
          <Pressable key={s} onPress={() => setSegment(s)} accessibilityRole="tab" accessibilityState={{ selected: segment === s }}
            style={[styles.segItem, segment === s && styles.segOn]}>
            <AppText variant="bodyMedium" style={{ color: segment === s ? colors.primary[700] : "#64748B" }}>
              {s === "buses" ? `Buses (${d.buses.length})` : `Routes (${d.routes.length})`}
            </AppText>
          </Pressable>
        ))}
      </View>

      {d.loading ? (
        <View style={{ gap: spacing.md, paddingTop: spacing.lg }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={84} radius={20} />)}</View>
      ) : err && (segment === "buses" ? d.buses : d.routes).length === 0 ? (
        <ErrorState message={err} onRetry={d.reload} />
      ) : segment === "buses" ? (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.bus.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} />}
          ListEmptyComponent={<EmptyState icon="bus-outline" title="No buses" message="No buses are registered yet." />}
          renderItem={({ item }) => {
            const m = STATE_META[item.state];
            return (
              <View style={styles.card} accessible accessibilityLabel={`Bus ${item.bus.busNumber}, ${m.label}`}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyMedium">{item.bus.busNumber}</AppText>
                    <AppText variant="caption" style={styles.muted}>{item.bus.registrationNumber} · {item.bus.capacity} seats</AppText>
                  </View>
                  <View style={[styles.pill, { backgroundColor: m.bg }]}><AppText variant="caption" style={{ color: m.color, fontWeight: "700" }}>{m.label}</AppText></View>
                </View>
                {item.route && <AppText variant="caption" style={styles.muted}>{item.route.routeCode} · {item.route.startLocation} → {item.route.endLocation}</AppText>}
              </View>
            );
          }}
        />
      ) : (
        <FlatList
          data={d.routes}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} />}
          ListEmptyComponent={<EmptyState icon="map-outline" title="No routes" message="No routes are registered yet." />}
          renderItem={({ item }) => (
            <View style={styles.card} accessible accessibilityLabel={`Route ${item.routeCode}, ${item.routeName}`}>
              <View style={styles.row}>
                <AppText variant="bodyMedium" style={{ flex: 1 }}>{item.routeCode} · {item.routeName}</AppText>
                <View style={[styles.pill, { backgroundColor: item.active ? "#D1FAE5" : "#E2E8F0" }]}>
                  <AppText variant="caption" style={{ color: item.active ? "#047857" : "#475569", fontWeight: "700" }}>{item.active ? "Active" : "Inactive"}</AppText>
                </View>
              </View>
              <AppText variant="caption" style={styles.muted}>{item.startLocation} → {item.endLocation} · {item.distanceKm} km</AppText>
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: "row", backgroundColor: colors.background.secondary, borderRadius: radius.lg, padding: 4, marginBottom: spacing.sm },
  segItem: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  segOn: { backgroundColor: "#FFFFFF" },
  list: { paddingTop: spacing.md, paddingBottom: spacing.xxxl, flexGrow: 1 },
  card: { backgroundColor: "#FFFFFF", borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border.light, padding: spacing.lg, gap: spacing.xs, marginBottom: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  muted: { color: "#64748B" },
});
