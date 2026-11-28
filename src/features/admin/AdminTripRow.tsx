import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { TripResponse } from "@/features/passenger/passenger.types";
import { parseServerTime } from "@/features/tracking/tracking.logic";
import { colors, radius, spacing } from "@/theme";
import { formatTime } from "@/utils/date";

const clock = (v?: string | null) => {
  const ms = parseServerTime(v);
  return ms === null ? "--" : formatTime(new Date(ms));
};

/** One trip in an admin list. Tapping opens the live monitor. */
export const AdminTripRow = memo(function AdminTripRow({ trip, onPress }: { trip: TripResponse; onPress: (id: string) => void }) {
  const live = trip.status === "IN_PROGRESS";
  return (
    <Pressable
      onPress={() => onPress(trip.id)}
      accessibilityRole="button"
      accessibilityLabel={`Trip ${trip.busNumber} on ${trip.routeCode}, ${trip.status.replace("_", " ")}. Open live monitor`}
      style={styles.card}
    >
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyMedium">{trip.busNumber} · {trip.routeCode}</AppText>
          <AppText variant="caption" style={styles.muted} numberOfLines={1}>{trip.routeName}</AppText>
        </View>
        <StatusBadge status={trip.status} />
      </View>
      <View style={styles.meta}>
        <AppText variant="caption" style={styles.muted}>Driver: {trip.driverName || "--"}</AppText>
        <AppText variant="caption" style={styles.muted}>
          {live && trip.actualStartTime ? `Started ${clock(trip.actualStartTime)}` : `Scheduled ${clock(trip.scheduledStartTime)}`}
        </AppText>
      </View>
      {live && (
        <AppText variant="caption" style={trip.lastLocationUpdate ? styles.gps : styles.noGps}>
          {trip.lastLocationUpdate ? `Last GPS point at ${clock(trip.lastLocationUpdate)}` : "No GPS received yet"}
        </AppText>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { backgroundColor: "#FFFFFF", borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border.light, padding: spacing.lg, gap: spacing.sm, marginBottom: spacing.md },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  meta: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  muted: { color: "#64748B" },
  gps: { color: colors.primary[700], fontWeight: "600" },
  noGps: { color: "#B45309", fontWeight: "600" },
});
