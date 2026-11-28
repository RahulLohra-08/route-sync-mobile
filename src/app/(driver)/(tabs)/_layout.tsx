import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/theme";

type Icon = ComponentProps<typeof Ionicons>["name"];
const tab = (title: string, icon: Icon, focused: Icon) => ({
  title,
  tabBarIcon: ({ color, size, focused: f }: { color: ColorValue; size: number; focused: boolean }) => <Ionicons name={f ? focused : icon} size={size} color={color} />,
});

/** Driver navigation: Dashboard, Trips, Bus, Profile. The active trip opens as its own full screen. */
export default function DriverTabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary[700],
        tabBarInactiveTintColor: "#94A3B8",
        tabBarStyle: { height: 62 + insets.bottom, paddingBottom: 8 + insets.bottom, paddingTop: 6, borderTopColor: colors.border.light },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="index" options={tab("Dashboard", "speedometer-outline", "speedometer")} />
      <Tabs.Screen name="trips" options={tab("Trips", "calendar-outline", "calendar")} />
      <Tabs.Screen name="bus" options={tab("Bus", "bus-outline", "bus")} />
      <Tabs.Screen name="profile" options={tab("Profile", "person-outline", "person")} />
    </Tabs>
  );
}
