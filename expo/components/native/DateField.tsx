import { createElement, useState } from "react";
import { Platform, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { useAppColorScheme, useThemeColors } from "@/lib/theme";

import type { DateFieldProps } from "./types";

const two = (n: number) => String(n).padStart(2, "0");

/** Web: the browser's own date or time input. The day changes in date mode and the time of day in time mode. */
export function DateField({ label, value, onChange, mode = "date" }: DateFieldProps) {
  const c = useThemeColors();
  const scheme = useAppColorScheme();
  const time = mode === "time";
  // A date half typed ("0002" on the way to 2026) stays in the field and changes nothing yet.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = time
    ? value.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : value.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const field = time
    ? `${two(value.getHours())}:${two(value.getMinutes())}`
    : `${value.getFullYear()}-${two(value.getMonth() + 1)}-${two(value.getDate())}`;
  const pick = (text: string) => {
    const parts = text.split(/[-:]/).map(Number);
    if (parts.length < (time ? 2 : 3) || parts.some(Number.isNaN) || (!time && parts[0] < 1970)) return setDraft(text);
    setDraft(null);
    const next = new Date(value);
    if (time) next.setHours(parts[0], parts[1], 0, 0);
    else next.setFullYear(parts[0], parts[1] - 1, parts[2]);
    onChange(next);
  };
  return (
    <View className="flex-row items-center justify-between py-1">
      <Text>{label}</Text>
      <View className="min-h-[44px] justify-center rounded-control bg-input px-item">
        {Platform.OS === "web" ? (
          createElement("input", {
            type: time ? "time" : "date",
            value: draft ?? field,
            onBlur: () => setDraft(null),
            "aria-label": label,
            onChange: (e: { target: { value: string } }) => pick(e.target.value),
            style: { font: "inherit", fontSize: 15, color: c.foreground, background: "transparent", border: 0, padding: 0, colorScheme: scheme },
          })
        ) : (
          <Text className="text-[15px]">{shown}</Text>
        )}
      </View>
    </View>
  );
}
