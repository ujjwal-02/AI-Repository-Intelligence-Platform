import React from "react";
import { useDS } from "../../constants/designSystem";

export default function Tag({ children, color, bg }) {
  const DS = useDS();
  const c = color || DS.tagDefault;
  return <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: .5, color: c, background: bg || `${c}18`, border: `1px solid ${c}30`, borderRadius: 3, padding: "2px 7px", fontFamily: DS.monoFont, whiteSpace: "nowrap", transition: "color .3s" }}>{children}</span>;
}
