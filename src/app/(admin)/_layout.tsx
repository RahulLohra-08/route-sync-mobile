import { Stack } from "expo-router";
import { RoleGate } from "@/components/common/RoleGate";

export default function AdminLayout() {
  return (
    <RoleGate group="admin">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="trip/[id]" options={{ animation: "slide_from_right" }} />
      </Stack>
    </RoleGate>
  );
}
