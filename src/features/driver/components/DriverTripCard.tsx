import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ConfirmationModal } from "@/components/common/ConfirmationModal";
import AppText from "@/components/common/AppText";
import { SecondaryButton } from "@/components/common/PrimaryButton";
import { SlideToConfirm } from "@/components/common/SlideToConfirm";
import { StatusBadge } from "@/components/common/StatusBadge";
import { OccupancyIndicator } from "@/components/tracking/OccupancyIndicator";
import { parseServerTime } from "@/features/tracking/tracking.logic";
import { delayLabel, startDelayMinutes } from "@/features/trips/trip.metrics";
import { colors, radius, spacing } from "@/theme";
import { formatTime } from "@/utils/date";
import { useDriverSession } from "../DriverSessionProvider";
import type { DriverTripResponse } from "../driver.types";

const clock = (v: string | null) => {
  const ms = parseServerTime(v);
  return ms === null ? "--" : formatTime(new Date(ms));
};

/**
 * Assigned-trip card. Start / complete are slide-to-confirm (one-handed, hard to trigger by accident,
 * single-fire). Only actions the backend permits for the trip's status are offered.
 */
export function DriverTripCard({ trip }: { trip: DriverTripResponse }) {
  const { busy, activeTrip, startTrip, completeTrip, cancelTrip } = useDriverSession();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const mine = busy?.tripId === trip.id ? busy.action : null;
  const anyBusy = busy !== null;

  const canStart = (trip.status === "SCHEDULED" || trip.status === "BOARDING") && (!activeTrip || activeTrip.id === trip.id);
  const canComplete = trip.status === "IN_PROGRESS";
  const canCancel = trip.status === "SCHEDULED" || trip.status === "BOARDING" || trip.status === "IN_PROGRESS";
  const delay = delayLabel(startDelayMinutes(trip));

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <AppText variant="h2">{trip.busNumber}</AppText>
          <AppText variant="caption" style={styles.muted}>{trip.registrationNumber}</AppText>
        </View>
        <StatusBadge status={trip.status} />
      </View>
      <AppText variant="bodyMedium">{trip.routeCode} · {trip.routeName}</AppText>
      <View style={{ gap: 2 }}>
        <AppText variant="caption" style={styles.muted}>Scheduled {clock(trip.scheduledStartTime)} – {clock(trip.scheduledEndTime)}</AppText>
        {trip.actualStartTime && <AppText variant="caption" style={{ color: delay.tone === "bad" ? colors.status.error : delay.tone === "warn" ? "#B45309" : "#64748B", fontWeight: "600" }}>Started {clock(trip.actualStartTime)} · {delay.text}</AppText>}
      </View>
      <OccupancyIndicator occupied={trip.currentOccupancy} total={trip.totalSeats} />

      {canStart && (
        <SlideToConfirm label={trip.status === "BOARDING" ? "Slide to start trip (boarding)" : "Slide to start trip"} disabled={anyBusy && mine !== "start"} onConfirm={() => startTrip(trip.id)} />
      )}
      {canComplete && <SlideToConfirm label="Slide to complete trip" disabled={anyBusy && mine !== "complete"} onConfirm={() => completeTrip(trip.id)} />}
      {canCancel && <SecondaryButton title="Cancel trip" onPress={() => setConfirmCancel(true)} disabled={anyBusy} />}

      <ConfirmationModal
        visible={confirmCancel}
        title="Cancel this trip?"
        message="Passengers will see it as cancelled. This can't be undone."
        confirmLabel="Cancel trip" destructive busy={mine === "cancel"}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={async () => { await cancelTrip(trip.id); setConfirmCancel(false); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light, gap: spacing.md },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  muted: { color: "#64748B" },
});
