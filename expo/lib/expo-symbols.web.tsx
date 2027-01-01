import type { SymbolViewProps } from "expo-symbols";
import { View } from "react-native";
import { Path, Svg } from "react-native-svg";

import paths from "./icon-paths.json";

/**
 * What `expo-symbols` is in the browser version (metro.config.js swaps it in): the same icons as drawn outlines.
 * Some browsers block web fonts (Firefox Focus on iPhone), and an icon font then shows empty boxes.
 */
export function SymbolView({ name, fallback, weight, size = 24, tintColor, style, type: _, scale: __, colors: ___, resizeMode: ____, animationSpec: _____, ...rest }: SymbolViewProps) {
  const web = typeof name === "object" ? name.web : undefined;
  const filled = typeof weight === "object" && weight.android != null;
  const d = web ? (paths as Record<string, string>)[filled ? `${web} filled` : web] : undefined;
  if (!d) return <>{fallback}</>;
  return (
    <View {...rest} style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 960 960" aria-hidden>
        <Path d={d} fill={tintColor ?? "#7d9bd4"} />
      </Svg>
    </View>
  );
}
