import { useState } from "react";
import { type DimensionValue, TextInput } from "react-native";

import { fieldNum, parseNum } from "@/lib/stats";
import { display, useThemeColors } from "@/lib/theme";

/** A number typed the way people type it ("62,5"); empty shows as the placeholder dash. */
export function NumField({ value, onChange, label, width = 76, dim }: { value: number; onChange: (n: number) => void; label: string; width?: DimensionValue; dim?: boolean }) {
  const c = useThemeColors();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : value ? fieldNum(value) : "";
  return (
    <TextInput
      accessibilityLabel={label}
      value={shown}
      placeholder="–"
      placeholderTextColor={c.mutedForeground}
      keyboardType="decimal-pad"
      selectTextOnFocus
      onFocus={() => {
        setText(value ? fieldNum(value) : "");
        setFocused(true);
      }}
      onBlur={() => setFocused(false)}
      onChangeText={(t) => {
        setText(t);
        onChange(parseNum(t));
      }}
      className="rounded-control bg-input text-center"
      style={{ width, flexShrink: 1, minWidth: 0, minHeight: 44, paddingVertical: 4, fontFamily: display.bold, fontSize: 24, color: dim ? c.mutedForeground : c.foreground }}
    />
  );
}
