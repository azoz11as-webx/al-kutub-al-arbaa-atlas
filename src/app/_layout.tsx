import {
  Amiri_400Regular,
  Amiri_700Bold,
} from "@expo-google-fonts/amiri";
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_600SemiBold,
} from "@expo-google-fonts/ibm-plex-sans-arabic";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationTheme, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo } from "react";
import { I18nManager, Platform, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AmbientField } from "../components/AmbientField";
import { DatabaseGate } from "../db/provider";
import { ThemeProvider, useTheme } from "../theme/theme";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

if (Platform.OS !== "web") {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}

function RootStack() {
  const { palette, isDark } = useTheme();
  const bare = usePathname() === "/intro";
  const navTheme = useMemo(
    () => ({
      ...(isDark ? DarkTheme : DefaultTheme),
      dark: isDark,
      colors: {
        ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
        primary: palette.accent,
        background: "transparent",
        card: palette.bgElevated,
        text: palette.ink,
        border: palette.line,
        notification: palette.danger,
      },
    }),
    [isDark, palette],
  );
  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "transparent" },
        animation: "slide_from_left",
      }}
    />
  );
  return (
    <NavigationTheme value={navTheme}>
      <View style={[styles.root, { backgroundColor: palette.bg }]}>
        <AmbientField />
        <View style={[styles.wash, { backgroundColor: palette.page }]} pointerEvents="none" />
        <View style={styles.app}>
          <StatusBar style={isDark ? "light" : "dark"} />
          {/* the shareable intro opens at once, without waiting for the library download */}
          {bare ? stack : <DatabaseGate>{stack}</DatabaseGate>}
        </View>
      </View>
    </NavigationTheme>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Amiri_400Regular,
    Amiri_700Bold,
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_600SemiBold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => undefined);
  }, [loaded, error]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RootStack />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, position: "relative" },
  wash: { ...StyleSheet.absoluteFill, zIndex: 0 },
  app: { flex: 1, zIndex: 1, backgroundColor: "transparent" },
});
