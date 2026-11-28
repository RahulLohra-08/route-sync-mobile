import { useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { AppHeader } from "@/components/common/AppHeader";
import AppText from "@/components/common/AppText";
import { FilterChips, type ChipOption } from "@/components/common/FilterChips";
import { StatusBadge } from "@/components/common/StatusBadge";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { useDriverSession } from "@/features/driver/DriverSessionProvider";
import { DriverTripCard } from "@/features/driver/components/DriverTripCard";
import { parseServerTime } from "@/features/tracking/tracking.logic";
import { delayLabel, startDelayMinutes } from "@/features/trips/trip.metrics";
import { colors, radius, spacing } from "@/theme";
import { formatTime } from "@/utils/date";

type Tab = "UPCOMING" | "HISTORY";
const when = (v: string | null) => {
  const ms = parseServerTime(v);
  if (ms === null) return "--";
  const d = new Date(ms);
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${formatTime(d)}`;
};

/** Assigned trips (active + upcoming) and history (completed / cancelled) from GET /api/v1/driver/trips. */
export default function DriverTrips() {
  const s = useDriverSession();
  const [tab, setTab] = useState<Tab>("UPCOMING");
  const upcoming = [...(s.activeTrip ? [s.activeTrip] : []), ...s.upcoming];
  const chips: ChipOption<Tab>[] = [{ key: "UPCOMING", label: "Assigned", count: upcoming.length }, { key: "HISTORY", label: "History", count: s.history.length }];

  return (
    <View style={styles.root}>
      <AppHeader title="Trips" subtitle="Your assignments">
        <FilterChips options={chips} value={tab} onChange={setTab} />
      </AppHeader>
      {s.loading ? (
        <View style={styles.pad}><Skeleton height={190} radius={20} /><Skeleton height={190} radius={20} /></View>
      ) : tab === "UPCOMING" ? (
        <FlatList data={upcoming} keyExtractor={(t) => t.id} contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={s.refreshing} onRefresh={s.refresh} />}
          ListHeaderComponent={s.actionError ? <AppText variant="bodyMedium" style={styles.error} accessibilityRole="alert">{s.actionError}</AppText> : null}
          ListEmptyComponent={<EmptyState icon="calendar-outline" title="No assigned trips" message="New assignments from dispatch appear here. Pull down to refresh." />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          renderItem={({ item }) => <DriverTripCard trip={item} />} />
      ) : (
        <FlatList data={s.history} keyExtractor={(t) => t.id} contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={s.refreshing} onRefresh={s.refresh} />}
          ListEmptyComponent={<EmptyState icon="time-outline" title="No past trips yet" message="Completed and cancelled trips will be listed here." />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          renderItem={({ item }) => {
            const d = delayLabel(startDelayMinutes(item));
            return (
              <View style={styles.hist}>
                <View style={styles.row}><AppText variant="bodyMedium" style={{ flex: 1 }}>{item.busNumber} · {item.routeCode}</AppText><StatusBadge status={item.status} /></View>
                <AppText variant="caption" style={styles.muted}>{item.routeName}</AppText>
                <AppText variant="caption" style={styles.muted}>{item.actualStartTime ? `Started ${when(item.actualStartTime)}` : `Scheduled ${when(item.scheduledStartTime)}`}{item.actualEndTime ? `  ·  Ended ${when(item.actualEndTime)}` : ""}</AppText>
                {item.actualStartTime && <AppText variant="caption" style={styles.muted}>{d.text} · peak occupancy not recorded</AppText>}
              </View>
            );
          }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background.secondary },
  pad: { padding: spacing.xl, gap: spacing.md },
  list: { padding: spacing.xl, paddingBottom: spacing.xxxl, flexGrow: 1 },
  hist: { padding: spacing.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.light, backgroundColor: "#FFFFFF", gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  muted: { color: "#64748B" },
  error: { color: colors.status.error, marginBottom: spacing.md },
});
