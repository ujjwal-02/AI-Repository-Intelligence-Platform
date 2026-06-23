import React from "react";
import { useDS } from "../../constants/designSystem";

export default function ProgressBar({ pct, color }) {
  const DS = useDS();
  return <div style={{ height: 2, background: DS.border, borderRadius: 1, overflow: "hidden", margin: "5px 0", transition: "background .3s" }}>
    <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 1, transition: "width .5s ease", boxShadow: `0 0 8px ${color}60` }} />
  </div>;
}
