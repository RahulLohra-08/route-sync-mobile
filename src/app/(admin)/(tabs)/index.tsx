import { useRouter } from "expo-router";
import { useMemo } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import Screen from "@/components/common/Screen";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { AdminTripRow } from "@/features/admin/AdminTripRow";
import { sortTripsForAdmin, summarizeBuses, summarizeTrips } from "@/features/admin/admin.logic";
import { useAdminData } from "@/features/admin/useAdminData";
import { useAppSelector } from "@/store/hooks";
import { colors, radius, spacing } from "@/theme";

export default function AdminOverview() {
  const router = useRouter();
  const name = useAppSelector((s) => s.auth.user?.fullName)?.split(" ")[0];
  const d = useAdminData();

  const trips = useMemo(() => summarizeTrips(d.trips), [d.trips]);
  const buses = useMemo(() => summarizeBuses(d.buses), [d.buses]);
  const live = useMemo(() => sortTripsForAdmin(d.trips).filter((t) => t.status === "IN_PROGRESS"), [d.trips]);
  const drivers = useMemo(() => ({
    available: d.drivers.filter((x) => x.status === "AVAILABLE").length,
    onTrip: d.drivers.filter((x) => x.status === "ON_TRIP").length,
    off: d.drivers.filter((x) => x.status === "OFF_DUTY" || x.status === "SUSPEND").length,
  }), [d.drivers]);
  const activeRoutes = d.routes.filter((r) => r.active).length;
  const allFailed = Object.keys(d.errors).length === 4;

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} />}>
        <View>
          <AppText variant="caption" style={styles.muted}>{name ? `Hello, ${name}` : "Admin"}</AppText>
          <AppText variant="h1">Operations overview</AppText>
        </View>

        {d.loading ? (
          <><Skeleton height={96} radius={20} /><Skeleton height={96} radius={20} /><Skeleton height={140} radius={20} /></>
        ) : allFailed ? (
          <ErrorState message={d.errors.trips ?? "Could not load the dashboard."} onRetry={d.reload} />
        ) : (
          <>
            <Grid>
              <Stat label="Live trips" value={d.errors.trips ? "--" : trips.live} accent />
              <Stat label="Boarding" value={d.errors.trips ? "--" : trips.boarding} />
              <Stat label="Scheduled" value={d.errors.trips ? "--" : trips.scheduled} />
              <Stat label="Completed" value={d.errors.trips ? "--" : trips.completed} />
            </Grid>
            <Grid>
              <Stat label="Buses in service" value={d.errors.buses ? "--" : buses.active} sub={d.errors.buses ? undefined : `${buses.maintenance} maintenance · ${buses.inactive} inactive`} />
              <Stat label="Active routes" value={d.errors.routes ? "--" : activeRoutes} />
              <Stat label="Drivers on trip" value={d.errors.drivers ? "--" : drivers.onTrip} sub={d.errors.drivers ? undefined : `${drivers.available} available · ${drivers.off} off duty`} />
            </Grid>
            {Object.values(d.errors).length > 0 && (
              <AppText variant="caption" style={styles.warn} accessibilityRole="alert">
                Some figures couldn't load: {Object.values(d.errors).join(" ")}
              </AppText>
            )}

            <AppText variant="h3">Live now</AppText>
            {live.length === 0 ? (
              <EmptyState icon="radio-outline" title="No live trips" message="Trips appear here the moment a driver starts one." />
            ) : (
              live.map((t) => <AdminTripRow key={t.id} trip={t} onPress={(id) => router.push(`/(admin)/trip/${id}` as never)} />)
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const Grid = ({ children }: { children: React.ReactNode }) => <View style={styles.grid}>{children}</View>;
function Stat({ label, value, sub, accent }: { label: string; value: number | string; sub?: string; accent?: boolean }) {
  return (
    <View style={[styles.stat, accent && styles.statAccent]} accessible accessibilityLabel={`${label}: ${value}${sub ? `, ${sub}` : ""}`}>
      <AppText variant="h1" style={accent ? { color: colors.primary[700] } : undefined}>{value}</AppText>
      <AppText variant="caption" style={styles.muted}>{label}</AppText>
      {sub ? <AppText variant="caption" style={styles.muted}>{sub}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingBottom: spacing.xxxl },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  stat: { flexGrow: 1, flexBasis: "45%", padding: spacing.lg, borderRadius: radius.xl, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light, gap: 2 },
  statAccent: { backgroundColor: colors.primary[50], borderColor: colors.primary[600] },
  muted: { color: "#64748B" },
  warn: { color: "#B45309" },
});
