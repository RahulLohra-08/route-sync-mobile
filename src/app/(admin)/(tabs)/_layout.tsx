import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";

type Icon = ComponentProps<typeof Ionicons>["name"];
const tab = (title: string, icon: Icon) => ({
  title,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={icon} size={size} color={color} />,
});

export default function AdminTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#059669",
        tabBarInactiveTintColor: "#94A3B8",
        tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen name="index" options={tab("Overview", "grid-outline")} />
      <Tabs.Screen name="trips" options={tab("Trips", "calendar-outline")} />
      <Tabs.Screen name="fleet" options={tab("Fleet", "bus-outline")} />
      <Tabs.Screen name="profile" options={tab("Profile", "person-outline")} />
    </Tabs>
  );
}
