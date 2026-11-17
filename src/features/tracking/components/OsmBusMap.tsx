// src/features/tracking/components/OsmBusMap.tsx
// Live bus map on the key-free OSM engine. Same props as the Google version.
import { useMemo } from "react";
import { colors } from "@/theme";
import { type LiveBusMapProps } from "./GoogleBusMap";
import { OsmMapView, type MapMarker } from "../map/OsmMapView";
import { useSmoothedPoint } from "../map/useSmoothedPoint";

export function OsmBusMap({ fix, health, following, onFollowingChange, stops, selectedStopId, onStopPress, myLocation, bottomInset = 0 }: LiveBusMapProps) {
  const target = useMemo(
    () => (fix ? { latitude: fix.latitude, longitude: fix.longitude } : null),
    [fix?.latitude, fix?.longitude], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const shown = useSmoothedPoint(target); // marker AND camera glide to each new fix
  const stale = health !== "live";

  const markers = useMemo(() => {
    const out: MapMarker[] = [];
    stops?.forEach((s) =>
      out.push({ id: `stop:${s.id}`, kind: "stop", latitude: s.latitude, longitude: s.longitude, label: String(s.stopOrder), selected: s.id === selectedStopId }));
    if (myLocation) out.push({ id: "me", kind: "me", latitude: myLocation.latitude, longitude: myLocation.longitude, accuracyM: myLocation.accuracy ?? null });
    if (fix && shown) {
      out.push({ id: "bus", kind: "bus", latitude: shown.latitude, longitude: shown.longitude, heading: fix.heading, stale, accuracyM: fix.accuracy });
    }
    return out;
  }, [stops, selectedStopId, shown, fix?.heading, fix?.accuracy, stale, myLocation?.latitude, myLocation?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  // Straight line through the ordered stops. It is NOT the road path (the backend has no route-geometry endpoint).
  const lines = useMemo(
    () => (stops && stops.length > 1 ? [{ id: "route", color: colors.primary[600], width: 4, points: stops.map((s) => ({ latitude: s.latitude, longitude: s.longitude })) }] : []),
    [stops],
  );

  const hasBus = !!target;
  const fit = useMemo(() => {
    const stop = stops?.find((s) => s.id === selectedStopId);
    if (stop) return { key: `stop:${stop.id}`, points: [stop, ...(target ? [target] : [])] };
    if (!target && stops && stops.length > 0) return { key: "stops", points: stops };
    return null;
  }, [selectedStopId, stops, hasBus]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <OsmMapView
      markers={markers}
      lines={lines}
      focus={shown}
      following={following}
      onFollowingChange={onFollowingChange}
      fit={fit}
      bottomInset={bottomInset}
      onMarkerPress={(id, kind) => {
        if (kind !== "stop") return;
        const stop = stops?.find((s) => `stop:${s.id}` === id);
        if (stop) onStopPress?.(stop);
      }}
    />
  );
}
