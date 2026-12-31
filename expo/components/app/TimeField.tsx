import { useState } from "react";
import { type DimensionValue, TextInput } from "react-native";

import { MAX } from "@/lib/reps";
import { display, useThemeColors } from "@/lib/theme";

const show = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Minutes and seconds, typed as on a timer: the digits fill from the right, so 45 is 0:45 and 130 is 1:30. */
export function TimeField({ value, onChange, label, width = 76, dim, placeholder = "–" }: { value: number; onChange: (minutes: number) => void; label: string; width?: DimensionValue; dim?: boolean; placeholder?: string }) {
  const c = useThemeColors();
  // What is being typed, kept as typed: "0:90" becomes 1:30 only when the field is left.
  const [text, setText] = useState<string | null>(null);
  const seconds = Math.round(value * 60);
  return (
    <TextInput
      accessibilityLabel={label}
      value={text ?? (seconds ? show(seconds) : "")}
      placeholder={placeholder}
      placeholderTextColor={placeholder === MAX ? c.foreground : c.mutedForeground}
      keyboardType="number-pad"
      selectTextOnFocus
      onFocus={() => setText(seconds ? show(seconds) : "")}
      onBlur={() => setText(null)}
      onChangeText={(t) => {
        const digits = t.replace(/\D/g, "").replace(/^0+/, "").slice(0, 5);
        const min = Number(digits.slice(0, -2) || 0);
        const sec = Number(digits.slice(-2) || 0);
        setText(digits ? `${min}:${String(sec).padStart(2, "0")}` : "");
        onChange((min * 60 + sec) / 60);
      }}
      className="rounded-control bg-input text-center"
      style={{ width, flexShrink: 1, minWidth: 0, minHeight: 44, paddingVertical: 4, fontFamily: display.bold, fontSize: 24, color: dim ? c.mutedForeground : c.foreground }}
    />
  );
}
