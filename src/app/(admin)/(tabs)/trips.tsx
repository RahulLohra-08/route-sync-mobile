import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, StyleSheet, TextInput, View } from "react-native";
import AppText from "@/components/common/AppText";
import { FilterChips, type ChipOption } from "@/components/common/FilterChips";
import Screen from "@/components/common/Screen";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/feedback/Skeleton";
import { AdminTripRow } from "@/features/admin/AdminTripRow";
import { filterTrips, sortTripsForAdmin, type AdminTripFilter } from "@/features/admin/admin.logic";
import { useAdminData } from "@/features/admin/useAdminData";
import { colors, radius, spacing } from "@/theme";

export default function AdminTrips() {
  const router = useRouter();
  const d = useAdminData();
  const [filter, setFilter] = useState<AdminTripFilter>("ALL");
  const [query, setQuery] = useState("");

  const sorted = useMemo(() => sortTripsForAdmin(d.trips), [d.trips]);
  const data = useMemo(() => filterTrips(sorted, filter, query), [sorted, filter, query]);
  const count = (f: AdminTripFilter) => filterTrips(sorted, f, "").length;
  const options: ChipOption<AdminTripFilter>[] = [
    { key: "ALL", label: "All", count: sorted.length },
    { key: "LIVE", label: "Live", count: count("LIVE") },
    { key: "BOARDING", label: "Boarding", count: count("BOARDING") },
    { key: "SCHEDULED", label: "Scheduled", count: count("SCHEDULED") },
    { key: "DONE", label: "Done", count: count("DONE") },
  ];

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <AppText variant="h1" style={{ marginBottom: spacing.md }}>Trips</AppText>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color="#64748B" />
          <TextInput value={query} onChangeText={setQuery} placeholder="Bus, route, driver" placeholderTextColor="#94A3B8"
            style={styles.input} autoCorrect={false} accessibilityLabel="Search trips" />
        </View>
        <FilterChips options={options} value={filter} onChange={setFilter} />
        {d.loading ? (
          <View style={{ gap: spacing.md, paddingTop: spacing.lg }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={110} radius={20} />)}</View>
        ) : d.errors.trips && d.trips.length === 0 ? (
          <ErrorState message={d.errors.trips} onRetry={d.reload} />
        ) : (
          <FlatList
            data={data}
            keyExtractor={(t) => t.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} />}
            ListEmptyComponent={<EmptyState icon="calendar-outline" title="No trips" message={query ? "Nothing matches your search." : "No trips in this category."} />}
            renderItem={({ item }) => <AdminTripRow trip={item} onPress={(id) => router.push(`/(admin)/trip/${id}` as never)} />}
          />
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.background.secondary, borderWidth: 1, borderColor: colors.border.light, marginBottom: spacing.md },
  input: { flex: 1, color: "#0F172A", fontSize: 15, paddingVertical: 10 },
  list: { paddingTop: spacing.md, paddingBottom: spacing.xxxl, flexGrow: 1 },
});
