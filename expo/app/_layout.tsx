// Gesture handler must load before navigation modules (Expo Router requirement).
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import "../lib/glass";
// One by one: the package's index would put all 18 styles in the app.
import { BarlowCondensed_600SemiBold } from "@expo-google-fonts/barlow-condensed/600SemiBold";
import { BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed/700Bold";
import { useFonts } from "@expo-google-fonts/barlow-condensed/useFonts";
import Constants from "expo-constants";
import { router, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colorScheme } from "nativewind";
import { useEffect, useLayoutEffect } from "react";
import { Platform, Pressable, Text as RNText, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AutoBackup } from "../components/app/AutoBackup";
import { RestAlert } from "../components/app/RestAlert";
import { UpdateNotice } from "../components/app/UpdateNotice";
import { Ground } from "../components/app/Backdrop";
import { LovablePreviewErrorReporter } from "../components/lovable-preview-error-reporter";
import { LovablePreviewSafeArea } from "../components/lovable-preview-safe-area";
import { LovablePreviewTextSelection } from "../components/lovable-preview-text-selection";
import { LovableSimulatorGuard } from "../components/lovable-simulator-guard";
import { platformStackOptions } from "../components/native/stackOptions";
import { OSBridge } from "../components/os/OSBridge";
import { ExpandHost } from "../components/ui/ExpandCard";
import { ReduceMotionSync, useEntranceReady } from "../lib/motion";
import { useL } from "../lib/i18n";
import { installHomeScreenTags, onIncomingHash, readIncomingHash } from "../lib/share/incoming";
import { installOffline } from "../lib/offline";
import { setPending } from "../lib/share/pending";
import { hydrate, useBlocked, useReady, useStore } from "../lib/store";
import { display, navigationThemes, palette, useAppColorScheme } from "../lib/theme";
import { ToastHost } from "../components/ui/Toast";

// Only Quick view has a document; the phone's type check has no DOM types.
declare const document: {
  documentElement: { classList: { toggle(token: string, force?: boolean): void } };
};

const userInterfaceStyle = Constants.expoConfig?.userInterfaceStyle ?? "light";

// A screen opened directly by a reload, as phones do with a tab left aside, gets Home under it, so back works.
export const unstable_settings = { anchor: "(tabs)" };

export default function RootLayout() {
  const scheme = useAppColorScheme();
  const entranceReady = useEntranceReady();
  const [fontsLoaded, fontError] = useFonts({ BarlowCondensed_600SemiBold, BarlowCondensed_700Bold });
  const ready = useReady();
  const blocked = useBlocked();
  const L = useL();
  const colors = palette[scheme];

  useEffect(() => {
    installHomeScreenTags();
    installOffline();
    hydrate();
  }, []);

  const shown = entranceReady && ready && (fontsLoaded || fontError != null);
  useEffect(() => {
    if (!shown) return;
    // The browser version: a shared link carries its data after "#".
    const open = (code: string) => {
      setPending(code);
      router.push("/import");
    };
    const code = readIncomingHash();
    if (code) open(code);
    onIncomingHash(open);
  }, [shown]);

  const theme = useStore((s) => s.settings.theme) ?? "auto";
  useLayoutEffect(() => {
    // The choice in Options wins. Left on automatic, native follows app.json's userInterfaceStyle by itself;
    // on web nothing reads it, so seed NativeWind's store.
    if (theme !== "auto") colorScheme.set(theme);
    else colorScheme.set(Platform.OS !== "web" || userInterfaceStyle === "automatic" ? "system" : userInterfaceStyle);
  }, [theme]);

  useLayoutEffect(() => {
    // NativeWind's web store follows the OS while unpinned but only toggles <html>'s `dark` class from set().
    if (Platform.OS !== "web") return;
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  if (blocked) {
    return (
      <View style={{ flex: 1, justifyContent: "center", gap: 20, padding: 24, backgroundColor: colors.background }}>
        <RNText style={{ fontSize: 18, color: colors.foreground }}>{L("Non riesco a leggere i dati salvati. Non ho toccato nulla.", "The saved data can't be read. Nothing was changed.")}</RNText>
        <Pressable accessibilityRole="button" onPress={() => hydrate()} style={{ minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.primary }}>
          <RNText style={{ fontSize: 17, fontWeight: "600", color: colors.primaryForeground }}>{L("Riprova", "Try again")}</RNText>
        </Pressable>
      </View>
    );
  }

  // A few milliseconds on Android and web, while storage answers which screens have had their entrance.
  if (!shown) return null;

  return (
    // Native gesture components need this root, and Expo Router does not provide it.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LovablePreviewErrorReporter>
          <LovablePreviewSafeArea>
            <LovableSimulatorGuard>
              <ThemeProvider value={navigationThemes[scheme]}>
                <LovablePreviewTextSelection />
                <ReduceMotionSync />
                <OSBridge />
                <RestAlert />
                <AutoBackup />
                <UpdateNotice />
                <StatusBar style="auto" />
                <ExpandHost>
                  <Stack
                    screenLayout={({ children }) => <Ground>{children}</Ground>}
                    screenOptions={{
                      headerShown: true,
                      // Screens name themselves; until one has loaded, its file name ("plan/[id]") must not show.
                      title: "",
                      headerBackButtonDisplayMode: "minimal",
                      headerShadowVisible: false,
                      headerTintColor: colors.foreground,
                      headerTitleStyle: { color: colors.foreground, fontFamily: display.semi, fontSize: 22 },
                      headerStyle: Platform.OS === "web" ? { backgroundColor: "transparent" } : undefined,
                      contentStyle: { backgroundColor: colors.background },
                      ...platformStackOptions,
                    }}
                  >
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                    <Stack.Screen name="session" options={{ title: L("Allenamento", "Workout"), gestureEnabled: true }} />
                    <Stack.Screen name="general-options" options={{ title: L("Generale", "General") }} />
                    <Stack.Screen name="workout-options" options={{ title: L("Allenamento", "Workout") }} />
                    <Stack.Screen name="plan-options/[id]" options={{ title: L("Opzioni della scheda", "Plan options") }} />
                    <Stack.Screen name="plan-models" options={{ title: L("Modelli di scheda", "Plan templates") }} />
                    <Stack.Screen name="plan-copy" options={{ title: L("Copia una scheda", "Copy a plan") }} />
                    <Stack.Screen name="plan-pdf/[id]" options={{ title: L("Scheda in PDF", "Plan as PDF") }} />
                    <Stack.Screen name="support" options={{ title: L("Supporto", "Support") }} />
                    <Stack.Screen name="import" options={{ title: L("Importa", "Import"), presentation: "modal" }} />
                    <Stack.Screen name="send" options={{ title: L("Invia al trainer", "Send to trainer") }} />
                    <Stack.Screen name="pass" options={{ title: L("Pass palestra", "Gym pass") }} />
                    <Stack.Screen name="backup" options={{ title: L("Dati e backup", "Data and backup") }} />
                    <Stack.Screen name="other-app" options={{ title: L("Da un'altra app", "From another app") }} />
                    <Stack.Screen name="ai-plan" options={{ title: L("Crea con l'IA", "Create with AI") }} />
                    <Stack.Screen name="photos" options={{ title: L("Foto", "Photos") }} />
                    <Stack.Screen name="photo/[id]" options={{ title: L("Foto", "Photo") }} />
                    <Stack.Screen name="exercise-picker" options={{ title: L("Scegli esercizio", "Pick an exercise"), presentation: "modal" }} />
                  </Stack>
                </ExpandHost>
                <ToastHost />
              </ThemeProvider>
            </LovableSimulatorGuard>
          </LovablePreviewSafeArea>
        </LovablePreviewErrorReporter>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
