import React, { useContext } from "react";
import { useDS, ThemeModeContext } from "../../constants/designSystem";

export default function TopNav({ page, setPage }) {
  const DS = useDS();
  const { toggleMode, mode } = useContext(ThemeModeContext);
  const tabs = [
    { id: "builder", label: "CB Builder", icon: "🏗️" },
    { id: "release-notes", label: "Release Notes", icon: "📋" },
  ];
  return (
    <div style={{
      background: DS.bg1, borderBottom: `1px solid ${DS.border}`, padding: "0 28px", display: "flex", alignItems: "center", gap: 0, position: "relative", zIndex: 5, flexWrap: "wrap",
      boxShadow: mode === "light" ? "0 1px 4px rgba(15, 42, 74, 0.08)" : "0 1px 4px rgba(0,0,0,0.3)",
      transition: "background .3s, border-color .3s",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginRight: 36, padding: "14px 0" }}>
        <div style={{
          width: 34, height: 34, borderRadius: 6,
          background: `linear-gradient(135deg,${DS.logoGradient},${DS.logoGradient2})`,
          border: `1px solid ${DS.logoBorder}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          flexDirection: "column", gap: 2, flexShrink: 0,
          transition: "border-color .3s",
        }}>
          <div style={{ width: 14, height: 1.5, background: DS.logoBar, borderRadius: 1 }} />
          <div style={{ width: 10, height: 1.5, background: DS.goldLight, borderRadius: 1 }} />
          <div style={{ width: 12, height: 1.5, background: `${DS.logoBar}80`, borderRadius: 1 }} />
        </div>
        <div>
          <div style={{ fontFamily: DS.displayFont, fontWeight: 900, fontSize: 15, color: DS.text, letterSpacing: "0.5px", lineHeight: 1, transition: "color .3s" }}>
            CB <span style={{ color: DS.accent, transition: "color .3s" }}>Platform</span>
          </div>
          <div style={{ fontSize: 9, color: DS.textMuted, letterSpacing: 1.5, marginTop: 2, fontFamily: DS.monoFont }}>BUILD AUTOMATION</div>
        </div>
      </div>
      {tabs.map(t => (
        <button key={t.id} onClick={() => setPage(t.id)} style={{
          background: "none", border: "none", cursor: "pointer",
          padding: "20px 20px 18px", fontFamily: DS.displayFont, fontWeight: 700, fontSize: 12,
          color: page === t.id ? DS.accent : DS.textDim,
          borderBottom: page === t.id ? `2px solid ${DS.accent}` : "2px solid transparent",
          transition: "all .15s", letterSpacing: .8, textTransform: "uppercase",
        }}>
          {t.icon} {t.label}
        </button>
      ))}
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 10, fontFamily: DS.monoFont, color: DS.textDim, background: DS.bg2, border: `1px solid ${DS.border}`, borderRadius: 5, padding: "4px 10px", letterSpacing: .5, transition: "background .3s, border-color .3s, color .3s" }}>
          fyndna&nbsp;·&nbsp;<span style={{ color: DS.accent, fontWeight: 700 }}>Platform</span>
        </div>
        <button
          onClick={toggleMode}
          title={`Switch to ${mode === "light" ? "dark" : "light"} mode`}
          style={{
            background: DS.bg2, border: `1px solid ${DS.border}`, borderRadius: 6,
            cursor: "pointer", padding: "6px 10px", fontSize: 14,
            transition: "all .15s", display: "flex", alignItems: "center", gap: 4, color: DS.textDim,
          }}
        >
          {mode === "light" ? "🌙" : "☀️"}
        </button>
      </div>
    </div>
  );
}
