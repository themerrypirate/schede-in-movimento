import { Tabs } from "expo-router/js-tabs";
import { SymbolView } from "expo-symbols";

import { Ground } from "@/components/app/Backdrop";
import { FloatingTabBar } from "@/components/floating-tab-bar";
import { useL } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { tabs } from "@/lib/tabs";
import { useThemeColors } from "@/lib/theme";

export default function TabsLayout() {
  const c = useThemeColors();
  const L = useL();
  const ptOn = useStore((s) => s.settings.ptOn);
  return (
    // Sections that are not showing stay mounted underneath, so each one carries its own ground to cover them.
    <Tabs screenLayout={({ children }) => <Ground>{children}</Ground>} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: "transparent" }, tabBarActiveTintColor: c.primary }} tabBar={(props) => <FloatingTabBar {...props} />}>
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: L(tab.title[0], tab.title[1]),
            ...(tab.pt && !ptOn ? { href: null } : {}),
            tabBarIcon: ({ color, size }) => <SymbolView name={{ web: tab.md }} tintColor={color} size={size} />,
          }}
        />
      ))}
    </Tabs>
  );
}
