// Expandable bottom sheet with three snap points (peek / half / full).
// Drag the handle, tap it to cycle, or use the accessibility increment/decrement actions.
// The visible height is reported (only at snap time) so the map can keep the bus above the sheet.
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { PanResponder, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { colors, radius } from "@/theme";

const NAMES = ["collapsed", "half open", "fully open"] as const;

interface Props {
  children: ReactNode;
  bottomPadding?: number;
  onHeightChange?: (height: number) => void;
  initialSnap?: 0 | 1 | 2;
  scrollRef?: RefObject<ScrollView | null>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

export function TrackingBottomSheet({ children, bottomPadding = 0, onHeightChange, initialSnap = 1, scrollRef, contentContainerStyle }: Props) {
  const { height: screen } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const snaps = useMemo(() => [Math.min(236, screen * 0.3), screen * 0.5, screen * 0.82], [screen]);
  const [snap, setSnap] = useState<number>(initialSnap);
  const h = useSharedValue(snaps[initialSnap]);
  const start = useRef(0);
  const live = useRef({ snaps, snap, onHeightChange });
  live.current = { snaps, snap, onHeightChange };

  const go = (i: number) => {
    const target = Math.max(0, Math.min(2, i));
    setSnap(target);
    const to = live.current.snaps[target];
    h.value = reduceMotion ? withTiming(to, { duration: 0 }) : withSpring(to, { damping: 22, stiffness: 220 });
    live.current.onHeightChange?.(to);
  };

  useEffect(() => { go(live.current.snap); }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = h.value; },
    onPanResponderMove: (_e, g) => {
      const s = live.current.snaps;
      h.value = Math.max(s[0], Math.min(s[2], start.current - g.dy));
    },
    onPanResponderRelease: (_e, g) => {
      const s = live.current.snaps;
      if (Math.abs(g.dy) < 4 && Math.abs(g.dx) < 4) { go((live.current.snap + 1) % 3); return; } // tap = next snap
      let nearest = 0;
      s.forEach((v, i) => { if (Math.abs(v - h.value) < Math.abs(s[nearest] - h.value)) nearest = i; });
      if (g.vy < -0.6) nearest = Math.min(2, Math.max(nearest, live.current.snap + (h.value > s[live.current.snap] ? 0 : 1)));
      if (g.vy > 0.6) nearest = Math.max(0, Math.min(nearest, live.current.snap - (h.value < s[live.current.snap] ? 0 : 1)));
      go(nearest);
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const style = useAnimatedStyle(() => ({ height: h.value }));

  return (
    <Animated.View style={[styles.sheet, style]}>
      <View
        {...pan.panHandlers}
        style={styles.handleZone}
        accessible accessibilityRole="adjustable" accessibilityLabel="Trip details panel"
        accessibilityValue={{ text: NAMES[snap] }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => go(snap + (e.nativeEvent.actionName === "increment" ? 1 : -1))}
      >
        <View style={styles.grabber} />
      </View>
      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} scrollEnabled={snap > 0}
        contentContainerStyle={[{ paddingBottom: bottomPadding + 16 }, contentContainerStyle]}>
        {children}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "#FFFFFF", borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, overflow: "hidden", elevation: 12, shadowColor: "#0F172A", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: -4 } },
  handleZone: { height: 32, alignItems: "center", justifyContent: "center" },
  grabber: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border.medium },
});
