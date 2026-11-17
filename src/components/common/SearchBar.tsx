import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import AppText from "@/components/common/AppText";
import { colors, radius, spacing } from "@/theme";

interface Props {
  value?: string;
  onChangeText?: (t: string) => void;
  placeholder?: string;
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
  /** Makes the bar a button (e.g. on Home it opens Explore) instead of an input. */
  onPress?: () => void;
}

export function SearchBar({ value = "", onChangeText, placeholder = "Search buses, routes or stops", onSubmitEditing, autoFocus, onPress }: Props) {
  const body = (
    <View style={styles.bar}>
      <Ionicons name="search" size={20} color={colors.primary[700]} />
      {onPress ? (
        <AppText variant="body" style={styles.placeholder} numberOfLines={1}>{placeholder}</AppText>
      ) : (
        <TextInput
          value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#94A3B8"
          style={styles.input} autoCorrect={false} autoFocus={autoFocus} returnKeyType="search"
          onSubmitEditing={onSubmitEditing} accessibilityLabel="Search"
        />
      )}
      {!onPress && value.length > 0 && (
        <Pressable onPress={() => onChangeText?.("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={20} color="#94A3B8" />
        </Pressable>
      )}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel={placeholder}>{body}</Pressable> : body;
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 52, paddingHorizontal: spacing.lg, borderRadius: radius.xl, backgroundColor: "#FFFFFF", elevation: 3, shadowColor: "#0F172A", shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  input: { flex: 1, color: "#0F172A", fontSize: 16, paddingVertical: 12 },
  placeholder: { flex: 1, color: "#64748B" },
});
