/** Design tokens — the single source for DESIGN.md. Change a value here, never hard-code it in a screen. */

/** Corner radii: restrained. Pills for buttons and tags; cards stay modest. */
export const radius = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

/** Spacing, 4-pt grid. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48 } as const;

/** Type scale (before the reader's font scale). Hadith text is Amiri; UI is IBM Plex Sans Arabic. */
export const type = {
  caption: 12,
  small: 13,
  body: 15,
  ui: 16,
  title: 18,
  heading: 22,
  display: 32,
  hadith: 24,
  isnad: 18,
} as const;

/** Line-height multipliers. Vocalised Arabic needs room above and below the line. */
export const leading = { ui: 1.65, hadith: 2, isnad: 1.95, tight: 1.35 } as const;

export const fonts = {
  hadith: "Amiri_400Regular",
  hadithBold: "Amiri_700Bold",
  ui: "IBMPlexSansArabic_400Regular",
  uiSemi: "IBMPlexSansArabic_600SemiBold",
} as const;

/** Web box-shadows (native ignores them). Nearly none: the look is hairline, not lift. */
export const shadow = {
  card: "none",
  raised: "0 8px 28px rgba(0,0,0,0.45)",
  cardDark: "none",
} as const;

/** Touch target floor and reading column. */
export const layout = { touch: 44, column: 860, wide: 1100 } as const;
