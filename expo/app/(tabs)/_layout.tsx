import { NativeTabs } from "expo-router/native-tabs";

import { usePlatformTabsOptions } from "@/components/native";
import { useL } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { tabs } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";

export default function TabsLayout() {
  const options = usePlatformTabsOptions();
  const c = useThemeColors();
  const L = useL();
  const ptOn = useStore((s) => s.settings.ptOn);
  return (
    <NativeTabs {...options} tintColor={c.primary} indicatorColor={c.secondary} labelVisibilityMode="labeled">
      {tabs.filter((tab) => !tab.pt || ptOn).map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name} contentStyle={{ backgroundColor: "transparent" }}>
          <NativeTabs.Trigger.Icon sf={tab.sf} md={tab.md} />
          <NativeTabs.Trigger.Label>{L(tab.title[0], tab.title[1])}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
