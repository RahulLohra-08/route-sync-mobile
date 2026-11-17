import { DriverSessionProvider } from "@/features/driver/DriverSessionProvider";
import { Stack } from "expo-router";
import { RoleGate } from "@/components/common/RoleGate";

export default function DriverLayout() {
  // One provider => one trips store and one GPS loop for every driver tab.
  return (
    <RoleGate group="driver">
    <DriverSessionProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="active-trip" options={{ animation: "slide_from_right" }} />
      </Stack>
    </DriverSessionProvider>
    </RoleGate>
  );
}
