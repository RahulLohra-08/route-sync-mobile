import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import { OccupancyIndicator } from "@/components/tracking/OccupancyIndicator";
import { STATE_META } from "@/features/buses/busStatus";
import type { Recommendation } from "@/features/recommend/recommend.logic";
import { colors, radius, spacing } from "@/theme";

/** Shows WHY a bus is suggested. The ranking is a labelled client-side baseline, not a backend/AI result. */
export function RecommendationCard({ rec, rank, onPress }: { rec: Recommendation; rank: number; onPress: () => void }) {
  const { entry } = rec;
  const meta = STATE_META[entry.state];
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`Recommendation ${rank}: bus ${entry.bus.busNumber}, ${meta.label}. ${rec.reasons.join(". ")}`} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.rank}><AppText variant="caption" style={styles.rankText}>{rank}</AppText></View>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyMedium">{entry.bus.busNumber} · {entry.route?.routeCode}</AppText>
          <AppText variant="caption" style={styles.muted} numberOfLines={1}>{entry.route?.startLocation} → {entry.route?.endLocation}</AppText>
        </View>
        <View style={[styles.pill, { backgroundColor: meta.bg }]}><AppText variant="caption" style={{ color: meta.color, fontWeight: "700" }}>{meta.label}</AppText></View>
      </View>
      <View style={styles.reasons}>
        {rec.reasons.map((r) => (
          <View key={r} style={styles.reason}>
            <Ionicons name="checkmark-circle" size={14} color={colors.primary[600]} />
            <AppText variant="caption" style={styles.reasonText}>{r}</AppText>
          </View>
        ))}
      </View>
      {entry.trip && <OccupancyIndicator occupied={entry.trip.currentOccupancy} total={entry.trip.totalSeats} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#FFFFFF", borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border.light, padding: spacing.lg, gap: spacing.md, marginBottom: spacing.md },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rank: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary[50], alignItems: "center", justifyContent: "center" },
  rankText: { color: colors.primary[700], fontWeight: "800" },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  reasons: { gap: 4 },
  reason: { flexDirection: "row", alignItems: "center", gap: 6 },
  reasonText: { color: "#334155", flex: 1 },
  muted: { color: "#64748B" },
});
