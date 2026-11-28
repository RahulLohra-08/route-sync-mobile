// src/features/tracking/map/useSmoothedPoint.ts
// Glides a displayed point toward each new GPS fix instead of teleporting.
// Honors the OS "reduce motion" setting and snaps for large jumps.
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";

export interface Point { latitude: number; longitude: number }

export function useSmoothedPoint(target: Point | null, durationMs = 900): Point | null {
  const [shown, setShown] = useState<Point | null>(target);
  const shownRef = useRef<Point | null>(target);
  const frame = useRef<number | null>(null);
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotion.current = v; }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => { reduceMotion.current = v; });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (!target) { shownRef.current = null; setShown(null); return; }

    const from = shownRef.current;
    const jump = from && (Math.abs(from.latitude - target.latitude) > 0.05 || Math.abs(from.longitude - target.longitude) > 0.05);
    if (!from || jump || reduceMotion.current || durationMs <= 0) {
      shownRef.current = target; setShown(target); return;
    }

    const t0 = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / durationMs);
      const e = 1 - (1 - k) * (1 - k); // ease-out
      const p = {
        latitude: from.latitude + (target.latitude - from.latitude) * e,
        longitude: from.longitude + (target.longitude - from.longitude) * e,
      };
      shownRef.current = p; setShown(p);
      if (k < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => { if (frame.current !== null) cancelAnimationFrame(frame.current); };
  }, [target?.latitude, target?.longitude, durationMs]); // eslint-disable-line react-hooks/exhaustive-deps

  return shown;
}
