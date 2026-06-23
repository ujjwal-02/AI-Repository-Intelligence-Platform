import React from "react";
import { useDS } from "../../constants/designSystem";

export default function StepConnector({ done }) {
  const DS = useDS();
  return <div style={{ width: 2, flex: 1, minHeight: 16, background: done ? `${DS.greenLight}30` : DS.border, margin: "2px auto", transition: "background .3s" }} />;
}
