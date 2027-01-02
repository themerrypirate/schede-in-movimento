import { HeaderHeightContext } from "expo-router/react-navigation";
import { type ReactNode, useContext } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";

/**
 * A screen's whole content, shortened while the keyboard is open.
 * React Native measures it from its own top, not the screen's: on Android, without the bar above it, its last strip stayed under the keyboard.
 */
export function KeyboardRoom({ children }: { children: ReactNode }) {
  const header = useContext(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "android" ? header : 0}>
      {children}
    </KeyboardAvoidingView>
  );
}
