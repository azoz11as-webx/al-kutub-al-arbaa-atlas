import Storage from "./storage";
import { fonts, radius, shadow } from "./tokens";

export { radius, space, type, leading, fonts, shadow, layout } from "./tokens";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, useColorScheme, View } from "react-native";

export type Palette = {
  bg: string;
  bgElevated: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
  accentSoft: string;
  gold: string;
  highlight: string;
  highlightInk: string;
  danger: string;
  header: string;
  headerInk: string;
  headerMuted: string;
  chip: string;
  /** recessed surface (inputs, secondary notes) */
  sunken: string;
  /** a stronger rule for dividers that must be seen */
  lineStrong: string;
  goldSoft: string;
  /** text on accent / header-coloured fills */
  onAccent: string;
  /** modal backdrop */
  scrim: string;
  /** translucent page wash so the 3D field can show through without covering text */
  page: string;
  /** deep emerald fill for primary pills and active controls */
  accentFill: string;
};

export const lightPalette: Palette = {
  bg: "#F5FBF8",
  bgElevated: "#FFFFFF",
  ink: "#0B1612",
  muted: "#4E675C",
  line: "#D7E6DE",
  accent: "#0E6B4C",
  accentInk: "#F4FFF9",
  accentSoft: "#E6F6EE",
  gold: "#735C24",
  highlight: "#D8F3E6",
  highlightInk: "#0B1612",
  danger: "#8A372F",
  header: "rgba(245,251,248,0.92)",
  headerInk: "#0B1612",
  headerMuted: "#4E675C",
  chip: "#E6F0EA",
  sunken: "#EEF6F2",
  lineStrong: "#B7CBBF",
  goldSoft: "#F4EFE0",
  onAccent: "#F4FFF9",
  scrim: "rgba(0, 0, 0, 0.4)",
  page: "rgba(245,251,248,0.88)",
  accentFill: "#127A56",
};

export const darkPalette: Palette = {
  bg: "#000000",
  bgElevated: "#0C1411",
  ink: "#F2F7F4",
  muted: "#8FA39A",
  line: "#1E332B",
  accent: "#6ED9A8",
  accentInk: "#03150E",
  accentSoft: "#0C241C",
  gold: "#C9B896",
  highlight: "#143D2E",
  highlightInk: "#E6FFF4",
  danger: "#F0A8A0",
  header: "rgba(0,0,0,0.82)",
  headerInk: "#F2F7F4",
  headerMuted: "#8FA39A",
  chip: "#15241E",
  sunken: "#050807",
  lineStrong: "#2A463A",
  goldSoft: "#1C1913",
  onAccent: "#F4FFF9",
  scrim: "rgba(0, 0, 0, 0.75)",
  page: "rgba(0,8,5,0.62)",
  accentFill: "#127A56",
};

/** A raised paper surface: used by every card so the lift is identical everywhere. */
export function cardSurface(p: Palette) {
  return { backgroundColor: p.bgElevated, borderColor: p.line, boxShadow: "none" } as object;
}

export type ThemeMode = "system" | "light" | "dark";
export type AmbientMode = "auto" | "on" | "off";

export const FONT_SCALES = [
  { id: "s", value: 0.92, label: "صغير" },
  { id: "m", value: 1, label: "عادي" },
  { id: "l", value: 1.14, label: "كبير" },
  { id: "xl", value: 1.3, label: "أكبر" },
  { id: "xxl", value: 1.48, label: "كبير جداً" },
] as const;

type ThemeValue = {
  palette: Palette;
  isDark: boolean;
  mode: ThemeMode;
  scale: number;
  ambient: AmbientMode;
  setMode: (mode: ThemeMode) => void;
  setScale: (scale: number) => void;
  setAmbient: (mode: AmbientMode) => void;
  openSettings: () => void;
  font: (size: number) => number;
};

const ThemeContext = createContext<ThemeValue | null>(null);
const STORAGE_KEY = "kutub-prefs-v1";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("dark");
  const [scale, setScaleState] = useState(1);
  const [ambient, setAmbientState] = useState<AmbientMode>("auto");
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Storage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled || !raw) return;
        const parsed = JSON.parse(raw) as { mode?: ThemeMode; scale?: number; ambient?: AmbientMode };
        if (parsed.mode === "light" || parsed.mode === "dark" || parsed.mode === "system") {
          setModeState(parsed.mode);
        }
        if (typeof parsed.scale === "number") setScaleState(parsed.scale);
        if (parsed.ambient === "auto" || parsed.ambient === "on" || parsed.ambient === "off") {
          setAmbientState(parsed.ambient);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    Storage.setItem(STORAGE_KEY, JSON.stringify({ mode, scale, ambient })).catch(() => undefined);
  }, [mode, scale, ambient, ready]);

  const isDark = mode === "system" ? system === "dark" : mode === "dark";
  const palette = isDark ? darkPalette : lightPalette;

  const value = useMemo<ThemeValue>(
    () => ({
      palette,
      isDark,
      mode,
      scale,
      ambient,
      setMode: setModeState,
      setScale: setScaleState,
      setAmbient: setAmbientState,
      openSettings: () => setOpen(true),
      font: (size: number) => Math.round(size * scale),
    }),
    [palette, isDark, mode, scale, ambient],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
      <SettingsSheet open={open} onClose={() => setOpen(false)} />
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used within ThemeProvider");
  return value;
}

function SheetText({
  children,
  size,
  color,
  bold,
  hadith,
  style,
}: {
  children: string;
  size: number;
  color: string;
  bold?: boolean;
  hadith?: boolean;
  style?: object;
}) {
  return (
    <Text
      style={[
        {
          fontFamily: hadith
            ? fonts.hadith
            : bold
              ? fonts.uiSemi
              : fonts.ui,
          fontSize: size,
          color,
          textAlign: "right",
          writingDirection: "rtl",
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

function ChoiceRow({
  items,
  selected,
  onPick,
  fontSize,
}: {
  items: Array<[string, string]>;
  selected: string;
  onPick: (id: string) => void;
  fontSize: number;
}) {
  const { palette } = useTheme();
  return (
    <View style={styles.row}>
      {items.map(([id, label]) => {
        const on = selected === id;
        return (
          <Pressable
            key={id}
            onPress={() => onPick(id)}
            style={[
              styles.choice,
              {
                backgroundColor: on ? palette.accentFill : "transparent",
                borderColor: on ? palette.accentFill : palette.line,
              },
            ]}
          >
            <SheetText size={fontSize} color={on ? palette.onAccent : palette.ink} bold={on}>
              {label}
            </SheetText>
          </Pressable>
        );
      })}
    </View>
  );
}

function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme();
  const { palette } = theme;
  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: palette.bgElevated, borderColor: palette.line }]}
          onPress={() => undefined}
        >
          <View style={[styles.handle, { backgroundColor: palette.line }]} />
          <SheetText size={theme.font(22)} color={palette.ink} bold>
            المظهر والقراءة
          </SheetText>
          <SheetText size={theme.font(14)} color={palette.muted} style={styles.sectionLabel}>
            الألوان
          </SheetText>
          <ChoiceRow
            fontSize={theme.font(15)}
            selected={theme.mode}
            onPick={(id) => theme.setMode(id as typeof theme.mode)}
            items={[
              ["system", "تلقائي"],
              ["light", "فاتح"],
              ["dark", "داكن"],
            ]}
          />
          <SheetText size={theme.font(14)} color={palette.muted} style={styles.sectionLabel}>
            حجم الخط
          </SheetText>
          <ChoiceRow
            fontSize={theme.font(14)}
            selected={String(theme.scale)}
            onPick={(id) => theme.setScale(Number(id))}
            items={FONT_SCALES.map((step) => [String(step.value), step.label])}
          />
          <SheetText size={theme.font(14)} color={palette.muted} style={styles.sectionLabel}>
            الخلفية ثلاثية الأبعاد
          </SheetText>
          <ChoiceRow
            fontSize={theme.font(15)}
            selected={theme.ambient}
            onPick={(id) => theme.setAmbient(id as typeof theme.ambient)}
            items={[
              ["auto", "تلقائي"],
              ["on", "تشغيل"],
              ["off", "إيقاف"],
            ]}
          />
          <SheetText
            hadith
            size={theme.font(20)}
            color={palette.ink}
            style={[styles.sample, { backgroundColor: palette.sunken, borderColor: palette.line, borderWidth: 1 }]}
          >
            طَلَبُ الْعِلْمِ فَرِيضَةٌ عَلَى كُلِّ مُسْلِمٍ
          </SheetText>
          <Pressable onPress={onClose} style={[styles.done, { backgroundColor: palette.accentFill, boxShadow: "0 0 24px rgba(110, 217, 168, 0.22)" } as object]}>
            <SheetText size={theme.font(16)} color={palette.onAccent} bold>
              تم
            </SheetText>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.72)",
  },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 8,
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: radius.pill,
    marginBottom: 8,
  },
  sectionLabel: { marginTop: 8 },
  row: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  choice: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: "center",
  },
  sample: {
    marginTop: 8,
    borderRadius: radius.lg,
    padding: 14,
    lineHeight: 40,
  },
  done: {
    marginTop: 8,
    borderRadius: radius.pill,
    alignItems: "center",
    paddingVertical: 12,
    minHeight: 44,
  },
});
