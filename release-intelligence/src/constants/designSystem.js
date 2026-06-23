import { createTheme } from "@mui/material/styles";
import { createContext, useContext } from "react";

/* ═══════════════════════════════════════════════════════════════════
   DESIGN TOKENS — Light & Dark palettes
   All colors flow through here. Components use useDS() hook.
   ═══════════════════════════════════════════════════════════════════ */

const tokens = {
  light: {
    bg0: "#F0F4FA",
    bg1: "#FFFFFF",
    bg2: "#EAF0F8",
    bg3: "#D6E4F0",
    border: "#C2D4E8",
    borderHi: "#93B8D8",
    text: "#0F2A4A",
    textDim: "#3A5A7A",
    textMuted: "#7A94B0",
    accent: "#1A56A0",
    accentGlow: "#1A56A020",
    gold: "#B07D2A",
    goldGlow: "#B07D2A15",
    goldLight: "#E8C97A",
    green: "#0E7C5A",
    greenLight: "#4ACEA8",
    red: "#C0293A",
    redLight: "#FF5C5C",
    orange: "#B05A1A",
    purple: "#3B5EA6",
    pink: "#5B8CC8",
    slate: "#2a3f58",
    logoGradient: "#162236",
    logoGradient2: "#0c1424",
    logoBorder: "#2a4464",
    logoBar: "#C8DAED",
    working: "#C8DAED",
    tagDefault: "#6a8aaa",
    danger: "#E05C6A",
    dangerLight: "#FF7B8A",
    monoFont: "'IBM Plex Mono', 'Fira Code', monospace",
    displayFont: "'Outfit', 'Syne', sans-serif",
  },
  dark: {
    bg0: "#0D1117",
    bg1: "#161B22",
    bg2: "#1C2333",
    bg3: "#242D3E",
    border: "#30363D",
    borderHi: "#484F58",
    text: "#E6EDF3",
    textDim: "#8B949E",
    textMuted: "#6E7681",
    accent: "#58A6FF",
    accentGlow: "#58A6FF20",
    gold: "#D4A84A",
    goldGlow: "#D4A84A15",
    goldLight: "#E8C97A",
    green: "#3FB950",
    greenLight: "#56D364",
    red: "#F85149",
    redLight: "#FF6B6B",
    orange: "#D4895A",
    purple: "#7685D6",
    pink: "#79C0FF",
    slate: "#8B949E",
    logoGradient: "#0D1525",
    logoGradient2: "#060C18",
    logoBorder: "#30363D",
    logoBar: "#8B949E",
    working: "#79C0FF",
    tagDefault: "#8B949E",
    danger: "#F85149",
    dangerLight: "#FF6B6B",
    monoFont: "'IBM Plex Mono', 'Fira Code', monospace",
    displayFont: "'Outfit', 'Syne', sans-serif",
  },
};

/* ═══════════════════════════════════════════════════════════════════
   STATIC DS (backward compat — defaults to light)
   ═══════════════════════════════════════════════════════════════════ */
export const DS = tokens.light;

/* ═══════════════════════════════════════════════════════════════════
   THEME CONTEXT + HOOK
   ═══════════════════════════════════════════════════════════════════ */
export const ThemeModeContext = createContext({
  mode: "light",
  toggleMode: () => {},
});

export function useDS() {
  const { mode } = useContext(ThemeModeContext);
  return tokens[mode] || tokens.light;
}

/* ═══════════════════════════════════════════════════════════════════
   MUI THEME BUILDER — maps tokens → MUI palette for both modes
   ═══════════════════════════════════════════════════════════════════ */
export function createAppTheme(mode) {
  const t = tokens[mode] || tokens.light;
  return createTheme({
    palette: {
      mode,
      primary: {
        main: t.accent,
        light: t.pink,
        dark: mode === "light" ? "#0F2A4A" : "#1F6FEB",
        contrastText: mode === "light" ? "#ffffff" : "#0D1117",
      },
      secondary: {
        main: t.gold,
        light: t.goldLight,
        dark: mode === "light" ? "#8A6020" : "#B08C3A",
        contrastText: "#ffffff",
      },
      success: {
        main: t.green,
        light: t.greenLight,
        dark: mode === "light" ? "#065A40" : "#2EA043",
      },
      error: {
        main: t.red,
        light: t.redLight,
        dark: mode === "light" ? "#8B1A28" : "#C62828",
      },
      warning: {
        main: t.orange,
        light: t.goldLight,
        dark: mode === "light" ? "#7A3E10" : "#9A5A2A",
      },
      info: {
        main: t.purple,
        light: t.pink,
        dark: mode === "light" ? "#2A4470" : "#4C5DC0",
      },
      background: {
        default: t.bg0,
        paper: t.bg1,
      },
      text: {
        primary: t.text,
        secondary: t.textDim,
        disabled: t.textMuted,
      },
      divider: t.border,
      custom: {
        bg2: t.bg2,
        bg3: t.bg3,
        borderHi: t.borderHi,
        gold: t.gold,
        goldGlow: t.goldGlow,
        accentGlow: t.accentGlow,
      },
    },
    typography: {
      fontFamily: t.displayFont,
      h1: { fontWeight: 900, letterSpacing: "0.5px" },
      h2: { fontWeight: 900, fontSize: "22px" },
      h3: { fontWeight: 800, fontSize: "18px" },
      h4: { fontWeight: 800, fontSize: "15px" },
      subtitle1: { fontWeight: 700, fontSize: "13px" },
      subtitle2: { fontWeight: 700, fontSize: "12px", letterSpacing: "0.8px", textTransform: "uppercase" },
      body1: { fontSize: "13px" },
      body2: { fontSize: "12px" },
      caption: { fontSize: "10px", fontWeight: 700, letterSpacing: "0.5px" },
      overline: { fontSize: "9px", fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase" },
      mono: { fontFamily: t.monoFont },
    },
    shape: {
      borderRadius: 10,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: t.bg0,
            color: t.text,
            fontFamily: t.displayFont,
            transition: "background-color .3s, color .3s",
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 700,
            borderRadius: 7,
            letterSpacing: "0.3px",
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            boxShadow: mode === "light"
              ? "inset 0 1px 0 #ffffff05, 0 2px 12px #080e1a10"
              : "inset 0 1px 0 rgba(255,255,255,0.03), 0 2px 12px rgba(0,0,0,0.3)",
          },
        },
      },
    },
  });
}

/* ═══════════════════════════════════════════════════════════════════
   STATIC THEME (backward compat — light mode)
   ═══════════════════════════════════════════════════════════════════ */
export const theme = createAppTheme("light");
