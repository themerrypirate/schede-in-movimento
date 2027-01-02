import { SymbolView } from "expo-symbols";
import type { SFSymbol } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text as RNText, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { SlantFill } from "@/components/app/Flame";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { useToastClearance } from "@/lib/toast-clearance";
import { symbolProps } from "@/lib/symbols";
import { display, onFlame, space, useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Insets for a tab screen's scroll content: the status bar above, the floating bar below in the browser. */
export function useTabInsets() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  return {
    paddingTop: (Platform.OS === "ios" ? 0 : insets.top) + space.inset,
    paddingBottom: (Platform.OS === "web" ? clearance : 0) + space.group,
  };
}

/** A tab's title, in the cast-figure face, with its actions at the trailing edge. */
export function ScreenTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between px-margin" style={{ minHeight: 48 }}>
      <RNText
        accessibilityRole="header"
        className="steel flex-1 text-foreground"
        style={{ fontFamily: display.bold, fontSize: 40, lineHeight: 46, letterSpacing: 0.2, textTransform: "uppercase" }}
        numberOfLines={1}
      >
        {children}
      </RNText>
      {right}
    </View>
  );
}

export function IconButton({ icon, label, onPress, tint }: { icon: SFSymbol; label: string; onPress: () => void; tint?: string }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="items-center justify-center rounded-full active:bg-secondary"
      style={{ width: 44, height: 44 }}
    >
      <SymbolView {...symbolProps(icon)} size={24} tintColor={tint ?? c.foreground} />
    </Pressable>
  );
}

/** A number in the cast-figure face with its unit small on the same baseline. */
export function Figure({ value, unit, size = 28, color }: { value: string; unit?: string; size?: number; color?: string }) {
  const c = useThemeColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline" }}>
      <RNText style={{ fontFamily: display.bold, fontSize: size, lineHeight: size * 1.18, color: color ?? c.foreground, fontVariant: ["tabular-nums"] }}>
        {value}
      </RNText>
      {unit ? (
        <RNText style={{ fontSize: Math.max(13, size * 0.42), color: c.mutedForeground, marginLeft: 3, fontWeight: "500" }}>{unit}</RNText>
      ) : null}
    </View>
  );
}

export function SectionTitle({ children, right, className }: { children: string; right?: ReactNode; className?: string }) {
  return (
    <View className={cn("flex-row items-center justify-between px-margin", className)} style={{ minHeight: 28 }}>
      <RNText accessibilityRole="header" className="text-muted-foreground" style={{ fontFamily: display.semi, fontSize: 17, letterSpacing: 1, textTransform: "uppercase" }}>
        {children}
      </RNText>
      {right}
    </View>
  );
}

/** The glass every box is made of: a translucent fill with a light edge; the browser adds light and shadow (lib/glass.css). */
export const glass = "glass border border-white/80 bg-white/40 dark:border-white/[0.16] dark:bg-white/[0.07]";
/** The same glass for strips stacked into one box: the caller draws the edges, and there is no shadow between strips. */
export const glassFill = "border-white/80 bg-white/60 dark:border-white/[0.16] dark:bg-white/10";

/** One row of a list drawn as a single box, although the list renders its rows one by one. */
export const strip = (first: boolean, last: boolean) =>
  first && last
    ? cn("mx-margin overflow-hidden rounded-card", glass)
    : cn("mx-margin overflow-hidden border-x", glassFill, first && "strip-first rounded-t-card border-t", last && "strip-last rounded-b-card border-b");
/** For what scrolls under a header, or down to a fixed foot: the browser lets its edges melt away instead of cutting them. */
export const melt = "melt";
export const meltFoot = "melt-foot";

/** One list row: the whole row is the target. */
export function Row({
  title,
  detail,
  right,
  onPress,
  chevron,
  last,
  left,
}: {
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  last?: boolean;
  left?: ReactNode;
}) {
  const c = useThemeColors();
  const body = (
    <View className="flex-row items-center gap-item px-inset" style={{ minHeight: 56, paddingVertical: 8 }}>
      {left}
      <View className="flex-1">
        <Text className="font-medium" numberOfLines={2}>{title}</Text>
        {detail ? <Text variant="caption" numberOfLines={2}>{detail}</Text> : null}
      </View>
      {right}
      {chevron ? <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} /> : null}
    </View>
  );
  return (
    <View>
      {onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} className="active:bg-secondary">
          {body}
        </Pressable>
      ) : (
        body
      )}
      {last ? null : <View className="ml-inset h-hairline bg-border" />}
    </View>
  );
}

/** A group of rows on one surface. */
export function Group({ children, className, ...rest }: ViewProps) {
  return (
    <View className={cn("mx-margin overflow-hidden rounded-card", glass, className)} {...rest}>
      {children}
    </View>
  );
}

/** One element of a section in its own outlined box, so neighbours read as separate things. */
export function Panel({ children, className, ...rest }: ViewProps) {
  return (
    <View className={cn("mx-margin rounded-card p-inset", glass, className)} {...rest}>
      {children}
    </View>
  );
}

/** A pushed screen that scrolls and keeps its fields above the keyboard. */
export function Page({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  // Messages rise above the buttons pinned at the foot, however many there are.
  const [foot, setFoot] = useState(0);
  useToastClearance(footer ? foot - insets.bottom : 0);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} >
      <ScrollView
        className={footer ? meltFoot : melt}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: (footer ? space.inset : insets.bottom) + space.group }]}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View className="pt-item" style={{ paddingBottom: insets.bottom + space.item }} onLayout={(e) => setFoot(e.nativeEvent.layout.height)}>
          <View style={readable} className="px-margin">{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** The primary action: full width, slanted and lit like the flame, label in the cast-figure face. `ember` is the same shape at rest: it can be tapped, but does not call. */
export function BigButton({ label, onPress, tone = "primary", disabled }: { label: string; onPress: () => void; tone?: "primary" | "ember" | "quiet" | "danger"; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        "min-h-[52px] items-center justify-center rounded-control px-4",
        (tone === "primary" || tone === "ember") && "active:opacity-80",
        tone === "quiet" && cn(glass, "active:opacity-70"),
        tone === "danger" && "bg-destructive/15 active:opacity-70",
        disabled && "opacity-40",
      )}
    >
      {tone === "primary" || tone === "ember" ? <SlantFill quiet={tone === "ember"} /> : null}
      <RNText
        className={cn(tone === "ember" && "text-foreground", tone === "quiet" && "text-foreground", tone === "danger" && "text-destructive")}
        style={{ fontFamily: display.bold, fontSize: 20, letterSpacing: 0.8, textTransform: "uppercase", textAlign: "center", ...(tone === "primary" ? { color: onFlame } : null) }}
      >
        {label}
      </RNText>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn("min-h-[44px] items-center justify-center rounded-full px-4 active:opacity-70", selected ? "bg-foreground" : "bg-secondary")}
      style={{ minWidth: 44 }}
    >
      <Text className={cn("text-[15px] font-semibold", selected ? "text-background" : "text-foreground")}>{label}</Text>
    </Pressable>
  );
}

export function FieldLabel({ children }: { children: string }) {
  return <Text variant="caption" className="mb-inline px-margin">{children}</Text>;
}

/** A section that stays folded until its title is tapped; folded, it shows one figure that sums it up. */
/** `boxed` draws it as an outlined box of its own; its content then pads itself with the box inset. */
export function Disclosure({ title, summary, children, className, defaultOpen = false, open: held, onToggle, boxed }: { title: string; summary?: string; children?: ReactNode; className?: string; defaultOpen?: boolean; open?: boolean; onToggle?: (open: boolean) => void; boxed?: boolean }) {
  const c = useThemeColors();
  const [own, setOwn] = useState(defaultOpen);
  const open = held ?? own;
  const setOpen = (fn: (o: boolean) => boolean) => (onToggle ? onToggle(fn(open)) : setOwn(fn));
  return (
    <View className={cn(boxed && cn("mx-margin overflow-hidden rounded-card", glass), className)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        className={cn("min-h-[48px] flex-row items-center gap-stack active:opacity-60", boxed ? "px-inset" : "px-margin")}
      >
        <RNText className="flex-1 text-muted-foreground" style={{ fontFamily: display.semi, fontSize: 17, letterSpacing: 1, textTransform: "uppercase" }} numberOfLines={1}>
          {title}
        </RNText>
        {summary && !open ? <Text className="font-semibold">{summary}</Text> : null}
        <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={18} tintColor={c.mutedForeground} />
      </Pressable>
      {open && children ? <View className={boxed ? undefined : "pt-stack"}>{children}</View> : null}
    </View>
  );
}
