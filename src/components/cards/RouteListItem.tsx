import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import type { RouteResponse } from "@/features/passenger/passenger.types";
import { colors, radius, spacing } from "@/theme";

/** Vertical-list route row (the older RouteCard is a fixed-width carousel card). */
export function RouteListItem({ route, onPress }: { route: RouteResponse; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Route ${route.routeCode}, ${route.routeName}, ${route.startLocation} to ${route.endLocation}`} style={styles.row}>
      <View style={styles.badge}><AppText variant="caption" style={styles.badgeText}>{route.routeCode}</AppText></View>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyMedium" numberOfLines={1}>{route.routeName}</AppText>
        <AppText variant="caption" style={styles.muted} numberOfLines={1}>
          {route.startLocation} → {route.endLocation}{route.estimatedDurationMinutes ? ` · ~${route.estimatedDurationMinutes} min` : ""}{route.distanceKm ? ` · ${route.distanceKm} km` : ""}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 60, padding: spacing.lg, backgroundColor: "#FFFFFF", borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border.light, marginBottom: spacing.sm },
  badge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.md, backgroundColor: colors.primary[50] },
  badgeText: { color: colors.primary[700], fontWeight: "800" },
  muted: { color: "#64748B" },
});
