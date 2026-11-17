import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import { PrimaryButton } from "@/components/common/PrimaryButton";
import { OccupancyIndicator } from "@/components/tracking/OccupancyIndicator";
import { colors, radius, spacing } from "@/theme";
import { useDriverSession } from "../DriverSessionProvider";
import { clampSeats } from "../driver.logic";
import type { DriverTripResponse } from "../driver.types";

/**
 * Driver reports how many seats are taken. Saved to PATCH /api/v1/driver/trips/{id}/occupancy.
 * If the backend lacks that endpoint the controls lock and say why - nothing pretends to save.
 */
export function OccupancyEditor({ trip }: { trip: DriverTripResponse }) {
  const s = useDriverSession();
  const [draft, setDraft] = useState(trip.currentOccupancy);
  useEffect(() => setDraft(trip.currentOccupancy), [trip.id, trip.currentOccupancy]);

  const editable = (trip.status === "IN_PROGRESS" || trip.status === "BOARDING") && s.occupancySupported !== false;
  const dirty = draft !== trip.currentOccupancy;
  const step = (d: number) => setDraft((v) => clampSeats(v + d, trip.totalSeats));

  return (
    <View style={styles.card}>
      <AppText variant="h3">Passengers on board</AppText>
      <OccupancyIndicator occupied={draft} total={trip.totalSeats} />
      <View style={styles.stepper}>
        <Step icon="remove" label="One passenger fewer" disabled={!editable || draft <= 0} onPress={() => step(-1)} />
        <View style={styles.value} accessible accessibilityLabel={`${draft} of ${trip.totalSeats} seats taken`}>
          <AppText variant="h1">{draft}</AppText>
          <AppText variant="caption" style={styles.muted}>of {trip.totalSeats} seats</AppText>
        </View>
        <Step icon="add" label="One passenger more" disabled={!editable || draft >= trip.totalSeats} onPress={() => step(1)} />
      </View>
      <PrimaryButton title="Save occupancy" onPress={() => void s.updateOccupancy(trip.id, draft)} loading={s.occupancyBusy} disabled={!editable || !dirty} />
      {s.occupancyError && <AppText variant="caption" style={styles.error} accessibilityRole="alert">{s.occupancyError}</AppText>}
      {!s.occupancyError && trip.status !== "IN_PROGRESS" && trip.status !== "BOARDING" && (
        <AppText variant="caption" style={styles.muted}>Occupancy can be updated once the trip is boarding or running.</AppText>
      )}
    </View>
  );
}

function Step({ icon, label, onPress, disabled }: { icon: "add" | "remove"; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.step, disabled && { opacity: 0.4 }]}>
      <Ionicons name={icon} size={28} color={colors.primary[700]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: colors.border.light, gap: spacing.md },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.lg },
  step: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary[50], alignItems: "center", justifyContent: "center" },
  value: { alignItems: "center" },
  muted: { color: "#64748B" },
  error: { color: colors.status.error },
});
