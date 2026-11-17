import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/theme";

type Icon = ComponentProps<typeof Ionicons>["name"];
const tab = (title: string, icon: Icon, focused: Icon) => ({
  title,
  tabBarIcon: ({ color, size, focused: f }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={f ? focused : icon} size={size} color={color} />
  ),
});

/** Passenger navigation: Home, Explore, Track, Profile. */
export default function PassengerTabsLayout() {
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
      <Tabs.Screen name="index" options={tab("Home", "home-outline", "home")} />
      <Tabs.Screen name="explore" options={tab("Explore", "compass-outline", "compass")} />
      <Tabs.Screen name="track" options={tab("Track", "navigate-outline", "navigate")} />
      <Tabs.Screen name="profile" options={tab("Profile", "person-outline", "person")} />
    </Tabs>
  );
}
