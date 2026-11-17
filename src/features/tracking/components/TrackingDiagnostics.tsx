// src/features/tracking/components/TrackingDiagnostics.tsx
// "Connection details": everything needed to tell WHY tracking isn't working,
// without adb/logcat. Shows no tokens or personal data.
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "@/components/common/AppText";
import { ENV } from "@/config/env";
import { MAP_ENGINE } from "@/config/map";
import { useTileStatus } from "../map/useTileProvider";
import { colors, radius, spacing } from "@/theme";
import { formatAgo } from "../tracking.logic";
import type { TripTracking } from "../hooks/useTripTracking";


export function TrackingDiagnostics({ tracking, now }: { tracking: TripTracking; now: number }) {
  const [open, setOpen] = useState(false);
  const tile = useTileStatus();
  const { fix, snapshot, connection, health, error } = tracking;
  const rows: [string, string][] = [
    ["API server", ENV.API_URL],
    ["Live socket", `${ENV.WS_URL} - ${connection}`],
    ["Tracking status", health],
    ["Trip status", snapshot?.status ?? "not loaded"],
    ["Last position", fix ? `${fix.source}, received ${formatAgo(fix.receivedAt, now)}` : "none yet"],
    ["Map", MAP_ENGINE === "osm" ? `key-free tile map, source: ${tile.providerName}${tile.exhausted ? " (no source reachable)" : ""}` : "Google Maps"],
    ...(tile.notice && MAP_ENGINE === "osm" ? ([["Map note", tile.notice]] as [string, string][]) : []),
    ["Last error", error ?? "none"],
  ];
  return (
    <View>
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel="Connection details" style={styles.toggle}>
        <AppText variant="caption" style={styles.toggleText}>{open ? "Hide connection details" : "Connection details"}</AppText>
      </Pressable>
      {open && (
        <View style={styles.box}>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.row}>
              <AppText variant="caption" style={styles.k}>{k}</AppText>
              <AppText variant="caption" style={[styles.v, k === "Last error" && error ? { color: colors.status.error } : null]} selectable>{v}</AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  toggleText: { color: "#64748B", fontWeight: "600" },
  box: { backgroundColor: colors.background.secondary, borderRadius: radius.lg, padding: spacing.md, gap: 6 },
  row: { flexDirection: "row", gap: spacing.md },
  k: { color: "#64748B", width: 96 },
  v: { color: "#0F172A", flex: 1 },
});
