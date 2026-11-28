import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import AnimatedButton from "@/components/common/AnimatedButton";
import AppText from "@/components/common/AppText";
import { adminApi } from "@/features/admin/admin.api";
import { TripTrackingView } from "@/features/tracking/components/TripTrackingView";
import { getApiErrorMessage } from "@/services/api/api-client";
import { colors } from "@/theme";

/**
 * Admin live monitor. Position/status via admin endpoints + the same STOMP topic
 * (ADMIN is authorized to subscribe to any trip). Complete/Cancel call
 * PATCH /api/v1/admin/trips/{id}/complete|cancel; the backend enforces the
 * status rules, so a refused transition is shown to the admin as-is.
 */
export default function AdminTripMonitor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [busy, setBusy] = useState<"complete" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0); // remount the view to re-read trip status

  if (!id) return null;

  const act = (action: "complete" | "cancel") => {
    const text = action === "complete"
      ? { title: "Complete this trip?", body: "The driver's GPS sharing will stop." }
      : { title: "Cancel this trip?", body: "Passengers will see it as cancelled. This can't be undone." };
    Alert.alert(text.title, text.body, [
      { text: "Not now", style: "cancel" },
      {
        text: action === "complete" ? "Complete" : "Cancel trip", style: "destructive",
        onPress: async () => {
          if (busy) return; // no duplicate requests
          setBusy(action); setError(null);
          try {
            await (action === "complete" ? adminApi.completeTrip(id) : adminApi.cancelTrip(id));
            setReloadKey((k) => k + 1);
          } catch (e) {
            setError(getApiErrorMessage(e, `Could not ${action} the trip.`));
          } finally { setBusy(null); }
        },
      },
    ]);
  };

  return (
    <TripTrackingView
      key={reloadKey}
      tripId={id}
      mode="admin"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/(admin)/(tabs)" as never))}
      footer={
        <View style={styles.actions}>
          <AppText variant="bodyMedium">Admin actions</AppText>
          {error && <AppText variant="caption" style={styles.error} accessibilityRole="alert">{error}</AppText>}
          <AnimatedButton title="Complete trip" loading={busy === "complete"} disabled={busy === "cancel"} onPress={() => act("complete")} />
          <AnimatedButton title="Cancel trip" variant="danger" loading={busy === "cancel"} disabled={busy === "complete"} onPress={() => act("cancel")} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  actions: { gap: 8, paddingTop: 8 },
  error: { color: colors.status.error },
});
