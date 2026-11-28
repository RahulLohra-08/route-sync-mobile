// Slide-to-confirm control for consequential driver actions (start / complete trip).
// One-handed, hard to trigger by accident, and the action can fire only ONCE per slide
// (the knob stays locked while the request is running), which also prevents duplicate trips ops.
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import AppText from "@/components/common/AppText";
import { colors, radius } from "@/theme";

const KNOB = 56;
const THRESHOLD = 0.85;

interface Props {
  label: string;
  onConfirm: () => Promise<unknown> | void;
  disabled?: boolean;
  tone?: "primary" | "danger";
}

export function SlideToConfirm({ label, onConfirm, disabled, tone = "primary" }: Props) {
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const max = Math.max(0, width - KNOB - 8);
  const live = useRef({ max, disabled: !!disabled, busy: false, onConfirm });
  live.current = { max, disabled: !!disabled || busy, busy, onConfirm };
  const start = useRef(0);

  const fire = async () => {
    if (live.current.busy || live.current.disabled) return;
    setBusy(true);
    x.value = withTiming(live.current.max, { duration: reduceMotion ? 0 : 150 });
    try { await live.current.onConfirm(); } finally {
      setBusy(false);
      x.value = reduceMotion ? 0 : withSpring(0, { damping: 18, stiffness: 160 });
    }
  };

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !live.current.disabled,
    onMoveShouldSetPanResponder: () => !live.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = x.value; },
    onPanResponderMove: (_e, g) => { x.value = Math.min(live.current.max, Math.max(0, start.current + g.dx)); },
    onPanResponderRelease: () => {
      if (live.current.max > 0 && x.value >= live.current.max * THRESHOLD) void fire();
      else x.value = withSpring(0, { damping: 18, stiffness: 180 });
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const hintStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, x.value / Math.max(1, max * 0.6)) }));
  const bg = tone === "danger" ? colors.status.error : colors.primary[600];

  return (
    <View
      style={[styles.track, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }]}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible accessibilityRole="button" accessibilityLabel={`Slide to ${label}`}
      accessibilityState={{ disabled: !!disabled || busy, busy }}
      accessibilityActions={[{ name: "activate", label }]}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === "activate") void fire(); }}
    >
      <Animated.View style={[styles.hint, hintStyle]} pointerEvents="none">
        <AppText variant="button" style={styles.hintText}>{busy ? "Please wait..." : label}</AppText>
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={[styles.knob, knobStyle]}>
        <Ionicons name={busy ? "hourglass-outline" : "chevron-forward"} size={26} color={bg} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: KNOB + 8, borderRadius: radius.pill, justifyContent: "center", padding: 4 },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", elevation: 3 },
  hint: { ...({ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", paddingLeft: KNOB / 2 } as const) },
  hintText: { color: "#FFFFFF" },
});
