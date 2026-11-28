import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import type { IndexedStop } from "@/features/explore/search.logic";
import { formatDistance } from "@/features/routes/geo";
import { colors, radius, spacing } from "@/theme";

/** A stop and the route it belongs to; optional straight-line distance from the passenger. */
export function StopRow({ item, distanceKm, onPress }: { item: IndexedStop; distanceKm?: number; onPress: () => void }) {
  const label = `${item.stop.stopName}${item.route ? `, on route ${item.route.routeCode}` : ""}${distanceKm != null ? `, ${formatDistance(distanceKm)} away` : ""}`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.row}>
      <View style={styles.icon}><Ionicons name="location" size={18} color={colors.primary[700]} /></View>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyMedium" numberOfLines={1}>{item.stop.stopName}</AppText>
        <AppText variant="caption" style={styles.muted} numberOfLines={1}>
          {item.route ? `${item.route.routeCode} · ${item.route.routeName}` : item.stop.address}
        </AppText>
      </View>
      {distanceKm != null && <AppText variant="caption" style={styles.dist}>{formatDistance(distanceKm)}</AppText>}
      <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, backgroundColor: "#FFFFFF", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.light, marginBottom: spacing.sm },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary[50], alignItems: "center", justifyContent: "center" },
  muted: { color: "#64748B" },
  dist: { color: colors.primary[700], fontWeight: "700" },
});
