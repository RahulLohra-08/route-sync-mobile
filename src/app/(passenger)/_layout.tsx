// src/app/(passenger)/_layout.tsx

import { Stack } from "expo-router";
import { RoleGate } from "@/components/common/RoleGate";

export default function PassengerLayout() {
  return (
    <RoleGate group="passenger">
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />

      <Stack.Screen
        name="search"
        options={{
          animation: "slide_from_right",
        }}
      />

      <Stack.Screen
        name="route/[id]"
        options={{
          animation: "slide_from_right",
        }}
      />

      <Stack.Screen
        name="bus/[id]"
        options={{
          animation: "slide_from_right",
        }}
      />
    </Stack>
    </RoleGate>
  );
}
