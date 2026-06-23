import React from "react";
import { useDS } from "../../constants/designSystem";

export default function Dot({ status }) {
  const DS = useDS();
  const C = { SUCCESS: DS.greenLight, FAILURE: DS.redLight, WORKING: DS.working, QUEUED: DS.goldLight, pending: DS.slate, skipped: DS.slate };
  return <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: C[status] || DS.slate, flexShrink: 0, boxShadow: status === "WORKING" ? `0 0 8px ${C.WORKING}` : "none", animation: status === "WORKING" ? "pulse 1s infinite" : "none", transition: "background .3s" }} />;
}
