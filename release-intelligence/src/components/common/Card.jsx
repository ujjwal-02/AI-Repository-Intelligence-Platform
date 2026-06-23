import React from "react";
import { useDS } from "../../constants/designSystem";

export default function Card({ children, style = {}, accent }) {
  const DS = useDS();
  return <div style={{
    background: DS.bg1,
    border: `1px solid ${accent ? accent + "35" : DS.border}`,
    borderRadius: 10,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.02), 0 2px 12px rgba(0,0,0,0.07)",
    transition: "background .3s, border-color .3s",
    ...style,
  }}>{children}</div>;
}
