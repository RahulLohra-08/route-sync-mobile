import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import type { ConnectionState } from "@/features/tracking/tracking.types";
import { radius } from "@/theme";

const Pill = ({ icon, text, fg, bg }: { icon: React.ComponentProps<typeof Ionicons>["name"]; text: string; fg: string; bg: string }) => (
  <View style={[styles.pill, { backgroundColor: bg }]} accessible accessibilityLabel={text}>
    <Ionicons name={icon} size={14} color={fg} />
    <AppText variant="caption" style={{ color: fg, fontWeight: "700" }}>{text}</AppText>
  </View>
);

const NET: Record<ConnectionState, { text: string; icon: React.ComponentProps<typeof Ionicons>["name"]; fg: string; bg: string }> = {
  connected: { text: "Live link connected", icon: "wifi", fg: "#047857", bg: "#ECFDF5" },
  connecting: { text: "Connecting...", icon: "sync-outline", fg: "#475569", bg: "#F1F5F9" },
  idle: { text: "Not connected", icon: "cloud-offline-outline", fg: "#475569", bg: "#F1F5F9" },
  reconnecting: { text: "Reconnecting...", icon: "sync-outline", fg: "#B45309", bg: "#FEF3C7" },
  disconnected: { text: "Offline, retrying", icon: "cloud-offline-outline", fg: "#B45309", bg: "#FEF3C7" },
  error: { text: "Live link failed", icon: "warning-outline", fg: "#DC2626", bg: "#FEF2F2" },
};

/** State of the shared STOMP (WebSocket) connection. */
export function NetworkStatusIndicator({ connection }: { connection: ConnectionState }) {
  const n = NET[connection];
  return <Pill icon={n.icon} text={n.text} fg={n.fg} bg={n.bg} />;
}

export type GpsIndicatorState = "off" | "starting" | "sharing" | "unconfirmed" | "problem" | "permission";
const GPS: Record<GpsIndicatorState, { text: string; icon: React.ComponentProps<typeof Ionicons>["name"]; fg: string; bg: string }> = {
  off: { text: "GPS off", icon: "navigate-outline", fg: "#475569", bg: "#F1F5F9" },
  starting: { text: "GPS starting", icon: "navigate-outline", fg: "#B45309", bg: "#FEF3C7" },
  sharing: { text: "GPS sharing", icon: "navigate", fg: "#047857", bg: "#ECFDF5" },
  unconfirmed: { text: "GPS not confirmed", icon: "time-outline", fg: "#B45309", bg: "#FEF3C7" },
  problem: { text: "GPS problem", icon: "warning-outline", fg: "#DC2626", bg: "#FEF2F2" },
  permission: { text: "Location permission needed", icon: "lock-closed-outline", fg: "#DC2626", bg: "#FEF2F2" },
};
export function GpsStatusIndicator({ state }: { state: GpsIndicatorState }) {
  const g = GPS[state];
  return <Pill icon={g.icon} text={g.text} fg={g.fg} bg={g.bg} />;
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, alignSelf: "flex-start" },
});
