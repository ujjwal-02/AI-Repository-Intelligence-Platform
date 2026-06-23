import React from "react";
import { useDS } from "../../constants/designSystem";

export default function SectionLabel({ children }) {
  const DS = useDS();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
      <div style={{ width: 2, height: 12, background: DS.accent, borderRadius: 1, opacity: .6, transition: "background .3s" }} />
      <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 2, color: DS.textDim, fontFamily: DS.monoFont, textTransform: "uppercase" }}>{children}</div>
    </div>
  );
}
