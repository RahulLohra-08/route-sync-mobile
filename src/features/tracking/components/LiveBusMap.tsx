// src/features/tracking/components/LiveBusMap.tsx
// Picks the map engine (see src/config/map.ts). Default: key-free OpenStreetMap.
import { MAP_ENGINE } from "@/config/map";
import { OsmBusMap } from "./OsmBusMap";
import type { LiveBusMapProps } from "./GoogleBusMap";

export type { LiveBusMapProps } from "./GoogleBusMap";

export function LiveBusMap(props: LiveBusMapProps) {
  if (MAP_ENGINE === "google") {
    // Loaded lazily so the default path never touches the Google Maps native view.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { GoogleBusMap } = require("./GoogleBusMap") as typeof import("./GoogleBusMap");
    return <GoogleBusMap {...props} />;
  }
  return <OsmBusMap {...props} />;
}
