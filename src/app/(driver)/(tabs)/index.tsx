import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { AppHeader } from "@/components/common/AppHeader";
import AppText from "@/components/common/AppText";
import { PrimaryButton } from "@/components/common/PrimaryButton";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { GpsStatusIndicator, NetworkStatusIndicator } from "@/components/tracking/StatusIndicators";
import { useDriverSession } from "@/features/driver/DriverSessionProvider";
import { DriverTripCard } from "@/features/driver/components/DriverTripCard";
import { GpsStatusCard } from "@/features/driver/components/GpsStatusCard";
import { gpsIndicatorState } from "@/features/driver/driver.logic";
import { useNow } from "@/hooks/useNow";
import { useAppSelector } from "@/store/hooks";
import { colors, radius, spacing } from "@/theme";
import { getGreeting } from "@/utils/date";

export default function DriverDashboard() {
  const s = useDriverSession();
  const now = useNow(5_000);
  const user = useAppSelector((st) => st.auth.user);
  const focus = s.activeTrip ?? s.nextTrip;
  const g = s.gps;

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={s.refreshing} onRefresh={s.refresh} />}>
        <AppHeader subtitle={`${getGreeting(now)}${user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}`} title={s.activeTrip ? "Trip in progress" : focus ? "Next trip" : "Driver dashboard"}>
          <View style={styles.pills}>
            <GpsStatusIndicator state={gpsIndicatorState({ tripRunning: !!s.activeTrip, phase: g.phase, permission: g.permission, problem: g.problem, unconfirmed: g.unconfirmed, lastConfirmedAt: g.lastConfirmedAt })} />
            <NetworkStatusIndicator connection={g.connection} />
          </View>
        </AppHeader>

        <View style={styles.body}>
          {s.loading ? (
            <><Skeleton height={150} radius={20} /><Skeleton height={110} radius={20} /></>
          ) : s.loadError && s.trips.length === 0 ? (
            <ErrorState message={s.loadError} onRetry={s.refresh} />
          ) : (
            <>
              {s.actionError && <AppText variant="bodyMedium" style={styles.error} accessibilityRole="alert">{s.actionError}</AppText>}
              {focus ? (
                <>
                  <View style={styles.bus}>
                    <View style={styles.busIcon}><Ionicons name="bus" size={22} color={colors.primary[700]} /></View>
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" style={styles.muted}>ASSIGNED BUS</AppText>
                      <AppText variant="bodyMedium">{focus.busNumber} · {focus.registrationNumber}</AppText>
                      <AppText variant="caption" style={styles.muted} numberOfLines={1}>{focus.routeCode} · {focus.routeName}</AppText>
                    </View>
                  </View>
                  <DriverTripCard trip={focus} />
                  {s.activeTrip && <PrimaryButton title="Open active trip" onPress={() => router.push("/(driver)/active-trip" as never)} />}
                  {s.activeTrip && <GpsStatusCard gps={g} tripRunning now={now.getTime()} />}
                </>
              ) : (
                <EmptyState icon="bus-outline" title="No trip assigned" message="When dispatch assigns you a trip it will appear here. Pull down to refresh." />
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background.secondary },
  content: { paddingBottom: spacing.xxxl },
  body: { padding: spacing.xl, gap: spacing.lg },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  bus: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.primary[50] },
  busIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  muted: { color: "#64748B" },
  error: { color: colors.status.error },
});
