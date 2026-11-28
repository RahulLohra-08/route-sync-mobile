import { StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import { occupancyInfo, type OccupancyLevel } from "@/features/trips/trip.metrics";
import { colors, radius } from "@/theme";

const TONE: Record<OccupancyLevel, { fg: string; bg: string }> = {
  unknown: { fg: "#475569", bg: "#F1F5F9" },
  low: { fg: colors.primary[700], bg: colors.primary[50] },
  moderate: { fg: "#B45309", bg: "#FEF3C7" },
  high: { fg: "#C2410C", bg: "#FFEDD5" },
  full: { fg: colors.status.error, bg: "#FEF2F2" },
};

/** Seats from REAL trip fields (currentOccupancy / totalSeats). Never invents counts. */
export function OccupancyIndicator({ occupied, total, compact }: { occupied?: number | null; total?: number | null; compact?: boolean }) {
  const info = occupancyInfo(occupied, total);
  const tone = TONE[info.level];
  const text = info.level === "unknown" ? info.label : `${info.label} · ${info.seatsLeft} seat${info.seatsLeft === 1 ? "" : "s"} free`;
  return (
    <View accessible accessibilityLabel={`Occupancy: ${text}${info.percent !== null ? `, ${info.percent} percent full` : ""}`} style={compact ? undefined : styles.card}>
      <View style={styles.row}>
        <AppText variant="caption" style={{ color: tone.fg, fontWeight: "700" }}>{text}</AppText>
        {info.percent !== null && <AppText variant="caption" style={styles.muted}>{occupied}/{total}</AppText>}
      </View>
      {info.percent !== null && (
        <View style={[styles.track, { backgroundColor: tone.bg }]}><View style={[styles.fill, { width: `${info.percent}%`, backgroundColor: tone.fg }]} /></View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden", marginTop: 6 },
  fill: { height: 8, borderRadius: radius.pill },
  muted: { color: "#64748B" },
});
