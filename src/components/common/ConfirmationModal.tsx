import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import AnimatedButton from "@/components/common/AnimatedButton";
import AppText from "@/components/common/AppText";
import { radius, spacing } from "@/theme";

interface Props {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({ visible, title, message, confirmLabel, cancelLabel = "Not now", destructive, busy, onConfirm, onCancel }: Props) {
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(150)} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={busy ? undefined : onCancel} accessibilityLabel="Dismiss" />
        <Animated.View entering={FadeInDown.duration(250)} style={styles.card} accessibilityViewIsModal>
          <AppText variant="h2">{title}</AppText>
          <AppText variant="body" style={{ color: "#475569" }}>{message}</AppText>
          <View style={styles.actions}>
            <AnimatedButton title={confirmLabel} variant={destructive ? "danger" : "primary"} onPress={onConfirm} loading={busy} />
            <AnimatedButton title={cancelLabel} variant="secondary" onPress={onCancel} disabled={busy} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "center", padding: spacing.xl },
  card: { backgroundColor: "#FFFFFF", borderRadius: radius.xxl, padding: spacing.xl, gap: spacing.md },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
