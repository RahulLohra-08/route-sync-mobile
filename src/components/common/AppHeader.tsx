import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppText from "@/components/common/AppText";
import { colors, radius, spacing } from "@/theme";

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  /** Search bar / chips rendered inside the green header. */
  children?: ReactNode;
}

/** Green rounded header (matches the premium transit reference). Handles the status-bar inset itself. */
export function AppHeader({ title, subtitle, onBack, right, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.row}>
        {onBack && (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Go back" style={styles.back} hitSlop={8}>
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          {subtitle ? <AppText variant="caption" style={styles.subtitle}>{subtitle}</AppText> : null}
          <AppText variant="h1" style={styles.title} accessibilityRole="header">{title}</AppText>
        </View>
        {right}
      </View>
      {children ? <View style={{ marginTop: spacing.lg, gap: spacing.md }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.primary[600], paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  back: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  title: { color: "#FFFFFF" },
  subtitle: { color: "rgba(255,255,255,0.85)" },
});
