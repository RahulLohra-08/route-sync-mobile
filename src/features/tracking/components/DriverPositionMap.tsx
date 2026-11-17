// src/features/tracking/components/DriverPositionMap.tsx
// Small map on the driver's Trip tab showing the driver's OWN last GPS fix.
import { useMemo, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { MAP_ENGINE } from "@/config/map";
import { OsmMapView, type MapMarker } from "../map/OsmMapView";
import { useSmoothedPoint } from "../map/useSmoothedPoint";

interface Props { latitude: number | null; longitude: number | null; accuracy?: number | null }

export function DriverPositionMap({ latitude, longitude, accuracy }: Props) {
  const [following, setFollowing] = useState(true);
  const target = useMemo(() => (latitude != null && longitude != null ? { latitude, longitude } : null), [latitude, longitude]);
  const shown = useSmoothedPoint(target);
  const markers = useMemo<MapMarker[]>(
    () => (shown ? [{ id: "me", kind: "me", latitude: shown.latitude, longitude: shown.longitude, accuracyM: accuracy ?? null }] : []),
    [shown, accuracy],
  );

  if (MAP_ENGINE === "google") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const RNMaps = require("react-native-maps") as typeof import("react-native-maps");
    const MapView = RNMaps.default;
    return (
      <View style={StyleSheet.absoluteFill}>
        <MapView
          style={StyleSheet.absoluteFill}
          provider={Platform.OS === "android" ? RNMaps.PROVIDER_GOOGLE : undefined}
          region={target ? { ...target, latitudeDelta: 0.01, longitudeDelta: 0.01 } : undefined}
          initialRegion={{ latitude: 22.9734, longitude: 78.6569, latitudeDelta: 12, longitudeDelta: 12 }}
        >
          {target && <RNMaps.Marker coordinate={target} title="Your position" />}
        </MapView>
      </View>
    );
  }
  return <OsmMapView markers={markers} focus={shown} following={following} onFollowingChange={setFollowing} followZoom={16} />;
}
