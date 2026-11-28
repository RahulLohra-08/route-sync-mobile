// src/features/tracking/map/OsmMapView.tsx
//
// Key-free interactive map: OpenStreetMap raster tiles drawn with expo-image,
// our own pan / pinch / double-tap gestures (React Native touch system - no
// extra native module, so a Metro reload is enough), markers as plain views.
//
// Camera model: see mercator.ts. While `following`, the camera tracks `focus`;
// the first manual drag calls onFollowingChange(false) and shows "Recenter".
import AppText from "@/components/common/AppText";
import { colors, radius } from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  type Camera,
  MAX_ZOOM,
  MIN_ZOOM,
  cameraAt,
  fitBounds,
  lngLatToUV,
  metersPerPixel,
  panCamera,
  project,
  visibleTiles,
  withZoom,
} from "./mercator";
import { useTileProvider } from "./useTileProvider";

export interface MapLine {
  id: string;
  points: { latitude: number; longitude: number }[];
  color: string;
  width?: number;
}
export type MapMarkerKind = "bus" | "stop" | "me" | "start" | "end";
export interface MapMarker {
  id: string;
  kind: MapMarkerKind;
  latitude: number;
  longitude: number;
  label?: string;
  /** Stop name, shown as a caption under the start / end pins. */
  name?: string;
  selected?: boolean;
  heading?: number | null;
  stale?: boolean;
  accuracyM?: number | null;
}

interface Props {
  markers: MapMarker[];
  /** Polylines (drawn as rotated line segments - no SVG dependency). */
  lines?: MapLine[];
  /** Point the camera follows while `following` is true. */
  focus?: { latitude: number; longitude: number } | null;
  following: boolean;
  onFollowingChange: (following: boolean) => void;
  /** Fit these points in view whenever `key` changes. */
  fit?: {
    key: string;
    points: { latitude: number; longitude: number }[];
  } | null;
  /** Height covered by a bottom sheet; the camera centres in the visible part. */
  bottomInset?: number;
  onMarkerPress?: (id: string, kind: MapMarkerKind) => void;
  followZoom?: number;
}

// Neutral wide view of India until the first REAL coordinate arrives. No marker
// is ever drawn without data.
const DEFAULT_CAMERA: Camera = cameraAt(78.6569, 22.9734, 4);
const HIT_RADIUS = 26;
export const TERMINAL_COLORS = { start: "#16A34A", end: "#DC2626" } as const;
const TAP_MS = 350;
const DOUBLE_TAP_MS = 300;

const dist = (t: readonly { pageX: number; pageY: number }[]) =>
  Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

export function OsmMapView({
  markers,
  lines,
  focus,
  following,
  onFollowingChange,
  fit,
  bottomInset = 0,
  onMarkerPress,
  followZoom = 16,
}: Props) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);
  const tiles$ = useTileProvider();

  const camRef = useRef<Camera>(DEFAULT_CAMERA);
  const raf = useRef<number | null>(null);
  const followingRef = useRef(following);
  const focusedOnce = useRef(false);
  const g = useRef({
    last: null as { x: number; y: number } | null,
    pinch: null as number | null,
    sx: 0,
    sy: 0,
    at: 0,
    travelled: 0,
    multi: false,
    lastTap: 0,
  });
  const latest = useRef({
    markers,
    size,
    bottomInset,
    onMarkerPress,
    onFollowingChange,
  });
  latest.current = {
    markers,
    size,
    bottomInset,
    onMarkerPress,
    onFollowingChange,
  };
  followingRef.current = following;

  const vp = useMemo(
    () => ({ width: size.width, height: size.height, bottomInset }),
    [size.width, size.height, bottomInset],
  );

  /** Update the camera; React state is flushed at most once per frame. */
  const setCam = useCallback((next: Camera) => {
    camRef.current = next;
    if (raf.current === null) {
      raf.current = requestAnimationFrame(() => {
        raf.current = null;
        setCamera(camRef.current);
      });
    }
  }, []);
  useEffect(
    () => () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    },
    [],
  );

  // Follow: keep `focus` at the centre of the visible area.
  useEffect(() => {
    if (!following) {
      focusedOnce.current = false;
      return;
    }
    if (!focus || size.width === 0) return;
    const { u, v } = lngLatToUV(focus.longitude, focus.latitude);
    const zoom = focusedOnce.current
      ? camRef.current.zoom
      : Math.max(camRef.current.zoom, followZoom);
    focusedOnce.current = true;
    setCam({ u, v, zoom });
  }, [
    following,
    focus?.latitude,
    focus?.longitude,
    size.width,
    size.height,
    followZoom,
    setCam,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fit: frame the given points (e.g. selected stop + bus), then stop following.
  useEffect(() => {
    if (!fit || size.width === 0) return;
    const cam = fitBounds(fit.points, vp, 70, 16);
    if (!cam) return;
    setCam(cam);
    if (followingRef.current) onFollowingChange(false);
  }, [fit?.key, size.width, size.height, bottomInset]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTap = useCallback(
    (x: number, y: number) => {
      const { markers: ms, size: s, bottomInset: inset } = latest.current;
      const view = { width: s.width, height: s.height, bottomInset: inset };
      let best: { id: string; kind: MapMarkerKind; d: number } | null = null;
      for (const m of ms) {
        if (m.kind === "me") continue;
        const p = project(m.longitude, m.latitude, camRef.current, view);
        const py = m.kind === "start" || m.kind === "end" ? p.y - 22 : p.y; // pin body is above its tip
        const d = Math.hypot(p.x - x, py - y);
        if (d <= HIT_RADIUS && (!best || d < best.d))
          best = { id: m.id, kind: m.kind, d };
      }
      if (best) {
        latest.current.onMarkerPress?.(best.id, best.kind);
        return;
      }
      const now = Date.now();
      if (now - g.current.lastTap < DOUBLE_TAP_MS) {
        setCam(withZoom(camRef.current, camRef.current.zoom + 1));
        g.current.lastTap = 0;
      } else g.current.lastTap = now;
    },
    [setCam],
  );

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false, // never let a parent scroll view steal the map
        onPanResponderGrant: (e: GestureResponderEvent) => {
          const t = e.nativeEvent.touches;
          g.current = {
            ...g.current,
            last: t.length === 1 ? { x: t[0].pageX, y: t[0].pageY } : null,
            pinch: t.length >= 2 ? dist(t) : null,
            sx: e.nativeEvent.locationX,
            sy: e.nativeEvent.locationY,
            at: Date.now(),
            travelled: 0,
            multi: t.length >= 2,
          };
        },
        onPanResponderMove: (e: GestureResponderEvent) => {
          const t = e.nativeEvent.touches;
          const s = g.current;
          if (t.length >= 2) {
            // pinch zoom (around the view centre)
            const d = dist(t);
            if (s.pinch) {
              const dz = Math.log2(d / s.pinch);
              if (Math.abs(dz) > 0.002)
                setCam(withZoom(camRef.current, camRef.current.zoom + dz));
            }
            s.pinch = d;
            s.last = null;
            s.multi = true;
            s.travelled += 99;
            return;
          }
          const p = { x: t[0].pageX, y: t[0].pageY };
          if (!s.last) {
            s.last = p;
            s.pinch = null;
            return;
          }
          const dx = p.x - s.last.x,
            dy = p.y - s.last.y;
          s.last = p;
          s.travelled += Math.abs(dx) + Math.abs(dy);
          if (s.travelled > 6) {
            // ignore finger jitter, then drag
            if (followingRef.current) latest.current.onFollowingChange(false);
            setCam(panCamera(camRef.current, dx, dy));
          }
        },
        onPanResponderRelease: () => {
          const s = g.current;
          if (!s.multi && s.travelled < 8 && Date.now() - s.at < TAP_MS)
            handleTap(s.sx, s.sy);
        },
      }),
    [setCam, handleTap],
  );

  const tiles = useMemo(
    () => visibleTiles(camera, vp, tiles$.provider.url),
    [camera, vp, tiles$.provider.url],
  );
  const onLayout = (e: LayoutChangeEvent) =>
    setSize({
      width: e.nativeEvent.layout.width,
      height: e.nativeEvent.layout.height,
    });

  const zoomBy = (delta: number) =>
    setCam(withZoom(camRef.current, Math.round(camRef.current.zoom) + delta));
  const showRecenter = !following && !!focus;

  const rendered = useMemo(() => {
    const out: { m: MapMarker; x: number; y: number }[] = [];
    for (const m of markers) {
      const p = project(m.longitude, m.latitude, camera, vp);
      if (p.x > -80 && p.x < vp.width + 80 && p.y > -80 && p.y < vp.height + 80)
        out.push({ m, x: p.x, y: p.y });
    }
    // stops under, start/end above them, bus/me on top
    const rank = (k: MapMarkerKind) =>
      k === "stop" ? 0 : k === "start" || k === "end" ? 1 : 2;
    return out.sort(
      (a, b) =>
        rank(a.m.kind) - rank(b.m.kind) ||
        Number(!!a.m.selected) - Number(!!b.m.selected),
    );
  }, [markers, camera, vp]);

  return (
    <View
      style={styles.root}
      onLayout={onLayout}
      {...responder.panHandlers}
      accessibilityLabel="Live map. Drag to move, pinch or double-tap to zoom."
    >
      {tiles.map((t) => (
        <Image
          key={`${tiles$.provider.id}:${t.key}`}
          // OSM asks clients to identify themselves.
          source={{
            uri: t.url,
            headers: {
              "User-Agent": "RouteSync-Mobile/1.0 (public transport tracking)",
            },
          }}
          style={{
            position: "absolute",
            left: t.left,
            top: t.top,
            width: t.size + 0.5,
            height: t.size + 0.5,
          }}
          contentFit="fill"
          transition={0}
          cachePolicy="disk"
          pointerEvents="none"
          onLoad={tiles$.onLoad}
          onError={tiles$.onError}
        />
      ))}

      {lines?.map((l) => (
        <LineView key={l.id} line={l} camera={camera} vp={vp} />
      ))}

      {rendered.map(({ m, x, y }) => {
        const r =
          m.accuracyM && m.kind !== "stop"
            ? m.accuracyM / metersPerPixel(m.latitude, camera.zoom)
            : 0;
        return r >= 8 && r <= 500 ? (
          <View
            key={`${m.id}-acc`}
            pointerEvents="none"
            style={{
              position: "absolute",
              left: x - r,
              top: y - r,
              width: r * 2,
              height: r * 2,
              borderRadius: r,
              backgroundColor: m.stale
                ? "rgba(245,158,11,0.14)"
                : "rgba(5,150,105,0.14)",
            }}
          />
        ) : null;
      })}

      {rendered.map(({ m, x, y }) => (
        <MarkerView key={m.id} m={m} x={x} y={y} />
      ))}

      {tiles$.banner && (
        <View
          style={styles.banner}
          pointerEvents="none"
          accessibilityRole="alert"
        >
          <AppText
            variant="caption"
            style={{ color: "#B45309", textAlign: "center" }}
          >
            {tiles$.banner} Live tracking data keeps updating.
          </AppText>
        </View>
      )}

      <View
        pointerEvents="none"
        style={[styles.attribution, { bottom: bottomInset + 6 }]}
      >
        <Text style={styles.attributionText}>
          {tiles$.provider.attribution}
        </Text>
      </View>

      <View style={[styles.controls, { bottom: bottomInset + 16 }]}>
        <RoundButton
          icon="add"
          label="Zoom in"
          disabled={camera.zoom >= MAX_ZOOM - 0.01}
          onPress={() => zoomBy(1)}
        />
        <RoundButton
          icon="remove"
          label="Zoom out"
          disabled={camera.zoom <= MIN_ZOOM + 0.01}
          onPress={() => zoomBy(-1)}
        />
        {showRecenter && (
          <RoundButton
            icon="locate"
            label="Recenter map on the bus"
            onPress={() => onFollowingChange(true)}
            accent
          />
        )}
      </View>
    </View>
  );
}

function LineView({
  line,
  camera,
  vp,
}: {
  line: MapLine;
  camera: Camera;
  vp: { width: number; height: number; bottomInset?: number };
}) {
  const w = line.width ?? 4;
  const segs = useMemo(() => {
    const px = line.points.map((p) =>
      project(p.longitude, p.latitude, camera, vp),
    );
    const out: {
      k: string;
      mx: number;
      my: number;
      len: number;
      deg: number;
    }[] = [];
    for (let i = 0; i < px.length - 1; i++) {
      const a = px[i],
        b = px[i + 1];
      const off = (p: { x: number; y: number }) =>
        p.x < -300 ||
        p.x > vp.width + 300 ||
        p.y < -300 ||
        p.y > vp.height + 300;
      if (
        off(a) &&
        off(b) &&
        Math.sign(a.x - vp.width / 2) === Math.sign(b.x - vp.width / 2) &&
        Math.sign(a.y - vp.height / 2) === Math.sign(b.y - vp.height / 2)
      )
        continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1 || len > 8000) continue;
      out.push({
        k: `${line.id}-${i}`,
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2,
        len,
        deg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
      });
    }
    return out;
  }, [line, camera, vp]);
  return (
    <>
      {segs.map((s) => (
        <View
          key={s.k}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: s.mx - s.len / 2,
            top: s.my - w / 2,
            width: s.len,
            height: w,
            borderRadius: w / 2,
            backgroundColor: line.color,
            opacity: 0.55,
            transform: [{ rotate: `${s.deg}deg` }],
          }}
        />
      ))}
    </>
  );
}

function MarkerView({ m, x, y }: { m: MapMarker; x: number; y: number }) {
  if (m.kind === "stop") {
    const s = m.selected ? 30 : 22;
    return (
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: x - s / 2,
          top: y - s / 2,
          width: s,
          height: s,
          zIndex: m.selected ? 3 : 1,
        }}
      >
        <View
          style={[
            styles.stop,
            {
              width: s,
              height: s,
              borderRadius: s / 2,
              backgroundColor: m.selected ? colors.primary[700] : "#FFFFFF",
              borderColor: m.selected ? "#FFFFFF" : colors.primary[600],
            },
          ]}
        >
          <Text
            style={[
              styles.stopText,
              { color: m.selected ? "#FFFFFF" : colors.primary[700] },
            ]}
          >
            {m.label}
          </Text>
        </View>
      </View>
    );
  }
  if (m.kind === "start" || m.kind === "end") {
    const isStart = m.kind === "start";
    const c = isStart ? TERMINAL_COLORS.start : TERMINAL_COLORS.end;
    // Pin tip sits exactly on the coordinate: the pin is drawn ABOVE (x, y).
    return (
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: x - 60,
          top: y - 58,
          width: 120,
          height: 84,
          alignItems: "center",
          zIndex: 2,
        }}
      >
        <View
          style={[
            styles.pin,
            {
              backgroundColor: c,
              borderColor: m.selected ? "#0F172A" : "#FFFFFF",
            },
          ]}
        >
          <Ionicons
            name={isStart ? "play" : "flag"}
            size={16}
            color="#FFFFFF"
          />
        </View>
        <View style={[styles.pinTip, { borderTopColor: c }]} />
        <View style={[styles.pinTag, { backgroundColor: c }]}>
          <Text style={styles.pinTagText}>{isStart ? "START" : "END"}</Text>
        </View>
        {m.name ? (
          <Text numberOfLines={1} style={styles.pinName}>
            {m.name}
          </Text>
        ) : null}
      </View>
    );
  }
  if (m.kind === "me") {
    return (
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: x - 11,
          top: y - 11,
          width: 22,
          height: 22,
          zIndex: 4,
        }}
      >
        <View style={styles.meHalo}>
          <View style={styles.meDot} />
        </View>
      </View>
    );
  }
  const color = m.stale ? "#F59E0B" : colors.primary[600];
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: x - 28,
        top: y - 28,
        width: 56,
        height: 56,
        zIndex: 5,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {m.heading != null && (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              alignItems: "center",
              transform: [{ rotate: `${m.heading}deg` }],
            },
          ]}
        >
          <View style={[styles.arrow, { borderBottomColor: color }]} />
        </View>
      )}
      <View style={[styles.bus, { backgroundColor: color }]}>
        <Ionicons name="bus" size={18} color="#FFFFFF" />
      </View>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  disabled,
  accent,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accent?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.btn, disabled && { opacity: 0.4 }]}
    >
      <Ionicons
        name={icon}
        size={22}
        color={accent ? colors.primary[700] : "#0F172A"}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#E2E8F0",
    overflow: "hidden",
  },
  stop: { alignItems: "center", justifyContent: "center", borderWidth: 2 },
  stopText: { fontSize: 10, fontWeight: "800" },
  bus: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
    elevation: 4,
  },
  arrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 11,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    marginTop: 1,
  },
  pin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    elevation: 5,
    shadowColor: "#0F172A",
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  pinTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 9,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    marginTop: -2,
  },
  pinTag: {
    marginTop: 2,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  pinTagText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  pinName: {
    marginTop: 1,
    maxWidth: 120,
    fontSize: 10,
    fontWeight: "700",
    color: "#0F172A",
    backgroundColor: "rgba(255,255,255,0.85)",
    paddingHorizontal: 4,
    borderRadius: 4,
    overflow: "hidden",
  },
  meHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(37,99,235,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  meDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#2563EB",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  banner: {
    position: "absolute",
    top: 120,
    left: 24,
    right: 24,
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: "#FEF3C7",
  },
  attribution: {
    position: "absolute",
    left: 8,
    backgroundColor: "rgba(255,255,255,0.8)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  attributionText: { fontSize: 10, color: "#334155" },
  controls: { position: "absolute", right: 14, gap: 10, alignItems: "center" },
  btn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
    shadowColor: "#0F172A",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
});
