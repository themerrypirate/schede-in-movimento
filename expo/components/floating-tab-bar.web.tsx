import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";
import { Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppColorScheme, useThemeColors } from "@/lib/theme";
import { useToastClearance } from "@/lib/toast-clearance";

import type { TabAction } from "./tab-action-shared";

const BAR_HEIGHT = 62;
const BAR_GAP = 16;

/** Bottom space a tab screen's scroll content needs to clear the floating tab bar in Quick view. */
export function useTabBarClearance(): number {
  return BAR_HEIGHT + BAR_GAP * 2 + useSafeAreaInsets().bottom;
}

/**
 * Quick view's stand-in for the iOS 26 tab bar: a floating capsule over the content, the selected tab on a soft pill.
 *
 * Pass it to the web layout's `Tabs` as `tabBar={(props) => <FloatingTabBar {...props} action={tabAction} />}`; `action`
 * draws the app's main create action as a circle beside the bar, as iOS 26 does.
 */
export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  action,
}: BottomTabBarProps & { action?: TabAction }) {
  const colors = useThemeColors();
  const dark = useAppColorScheme() === "dark";
  const insets = useSafeAreaInsets();
  useToastClearance(BAR_HEIGHT + BAR_GAP);
  const glass = {
    backgroundColor: dark ? "rgba(30,34,44,0.88)" : "rgba(255,255,255,0.88)",
    borderWidth: 0.5,
    borderColor: dark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.95)",
    ...(Platform.OS === "web"
      ? ({
          backdropFilter: "blur(30px) saturate(180%)",
          WebkitBackdropFilter: "blur(30px) saturate(180%)",
          boxShadow: dark
            ? "0 12px 32px -6px rgba(0,0,0,0.6), inset 0 1px 1px rgba(255,255,255,0.22)"
            : "0 12px 32px -6px rgba(40,45,80,0.28), inset 0 1px 1px rgba(255,255,255,1)",
        } as object)
      : null),
  };
  const routes = state.routes.filter((r) => {
    const o = descriptors[r.key].options as {
      href?: string | null;
      tabBarItemStyle?: { display?: string };
    };
    return o.href !== null && o.tabBarItemStyle?.display !== "none";
  });
  return (
    <>
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: BAR_GAP + insets.bottom,
          alignItems: "center",
          paddingHorizontal: 12,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            maxWidth: "100%",
          }}
        >
          <View
            accessibilityRole="tablist"
            style={[
              glass,
              {
                flexDirection: "row",
                height: BAR_HEIGHT,
                padding: 4,
                gap: 2,
                flexShrink: 1,
                borderRadius: BAR_HEIGHT / 2,
              },
            ]}
          >
            {routes.map((route) => {
              const { options } = descriptors[route.key];
              const focused = state.routes[state.index]?.key === route.key;
              const tint = focused
                ? (options.tabBarActiveTintColor ?? colors.primary)
                : colors.foreground;
              const label =
                typeof options.tabBarLabel === "string"
                  ? options.tabBarLabel
                  : (options.title ?? route.name);
              const badge = options.tabBarBadge;
              const onPress = () => {
                const event = emitter.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              };
              return (
                <Pressable
                  key={route.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: focused }}
                  accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                  onPress={onPress}
                  style={{
                    // The tabs give way together, down to the smallest phones (320 px).
                    width: routes.length > 4 ? 66 : 80,
                    flexShrink: 1,
                    minWidth: 0,
                    minHeight: 44,
                    borderRadius: (BAR_HEIGHT - 8) / 2,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 2,
                    backgroundColor: focused
                      ? dark
                        ? "rgba(255,255,255,0.12)"
                        : "rgba(0,0,0,0.06)"
                      : "transparent",
                  }}
                >
                  <View>
                    {options.tabBarIcon?.({ focused, color: tint, size: 24 })}
                    {badge != null ? (
                      <View
                        style={{
                          position: "absolute",
                          top: -4,
                          right: -10,
                          minWidth: 18,
                          height: 18,
                          borderRadius: 9,
                          paddingHorizontal: 5,
                          backgroundColor: colors.destructive,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            fontSize: 11,
                            fontWeight: "600",
                          }}
                        >
                          {String(badge)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 11, fontWeight: "600", color: tint }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {action ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={action.title}
              onPress={() => router.push(action.href)}
              style={[
                glass,
                {
                  width: BAR_HEIGHT,
                  height: BAR_HEIGHT,
                  borderRadius: BAR_HEIGHT / 2,
                  alignItems: "center",
                  justifyContent: "center",
                },
              ]}
            >
              <SymbolView
                name={{ web: action.web } as never}
                tintColor={colors.primary}
                size={26}
              />
            </Pressable>
          ) : null}
        </View>
      </View>
    </>
  );
}
