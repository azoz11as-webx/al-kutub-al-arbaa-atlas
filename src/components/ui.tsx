import { type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native";
import type { Span } from "../lib/snippet";
import { useTheme } from "../theme/theme";
import { fonts, leading, radius, shadow } from "../theme/tokens";

type Weight = "regular" | "semi" | "bold";

const UI_FONT: Record<Weight, string> = {
  regular: fonts.ui,
  semi: fonts.uiSemi,
  bold: fonts.uiSemi,
};

const HADITH_FONT: Record<Weight, string> = {
  regular: fonts.hadith,
  semi: fonts.hadithBold,
  bold: fonts.hadithBold,
};

export function Txt({
  children,
  size = 16,
  weight = "regular",
  variant = "ui",
  color,
  style,
  numberOfLines,
  onPress,
}: {
  children: ReactNode;
  size?: number;
  weight?: Weight;
  variant?: "ui" | "hadith";
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  onPress?: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Text
      onPress={onPress}
      numberOfLines={numberOfLines}
      style={[
        {
          fontFamily: variant === "hadith" ? HADITH_FONT[weight] : UI_FONT[weight],
          fontSize: size,
          color: color ?? palette.ink,
          writingDirection: "rtl",
          textAlign: "right",
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function RichText({
  spans,
  size,
  color,
  hitColor,
  hitBackground,
  variant = "hadith",
  style,
}: {
  spans: Span[];
  size: number;
  color: string;
  hitColor: string;
  hitBackground: string;
  variant?: "ui" | "hadith";
  style?: StyleProp<TextStyle>;
}) {
  const fontFamily = variant === "hadith" ? HADITH_FONT.regular : UI_FONT.regular;
  return (
    <Text
      style={[
        {
          fontFamily,
          fontSize: size,
          lineHeight: Math.round(size * (variant === "hadith" ? leading.hadith : leading.ui)),
          color,
          writingDirection: "rtl",
          textAlign: "right",
        },
        style,
      ]}
    >
      {spans.map((span, index) =>
        span.hit ? (
          <Text key={index} style={{ backgroundColor: hitBackground, color: hitColor }}>
            {span.text}
          </Text>
        ) : (
          <Text key={index}>{span.text}</Text>
        ),
      )}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { palette, isDark } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.bgElevated, borderColor: palette.line, boxShadow: isDark ? shadow.cardDark : shadow.card } as object,
        style as object,
      ]}
    >
      {children}
    </View>
  );
}

/** A small label pill: book kicker, grading badge, status. `tone` picks the token pair. */
export function Badge({ children, tone = "neutral", size = 12 }: { children: ReactNode; tone?: "neutral" | "accent" | "gold" | "danger"; size?: number }) {
  const { palette } = useTheme();
  const map = {
    neutral: [palette.chip, palette.muted],
    accent: [palette.accentSoft, palette.accent],
    gold: [palette.goldSoft, palette.gold],
    danger: [palette.chip, palette.danger],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ alignSelf: "flex-start", backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 }}>
      <Txt size={size} weight="semi" color={fg}>
        {children}
      </Txt>
    </View>
  );
}

/** Secondary material (the «حاشية»): recessed, muted, ruled on the start edge — visibly beneath the verbatim text. */
export function Aside({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: palette.sunken, borderRadius: radius.md, borderStartWidth: 3, borderStartColor: palette.lineStrong, paddingVertical: 10, paddingHorizontal: 12, gap: 6 },
        style as object,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 6,
  },
});
