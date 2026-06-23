import React, { useState } from "react";
import { useDS } from "../../constants/designSystem";

export default function Btn({ children, onClick, variant = "primary", color, disabled, small, style = {} }) {
  const DS = useDS();
  const [hovered, setHovered] = useState(false);
  const c = color || DS.accent;

  const base = {
    borderRadius: 8,
    padding: small ? "6px 14px" : "10px 22px",
    fontFamily: DS.displayFont,
    fontSize: small ? 11 : 13,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.4 : 1,
    transition: "all .2s ease",
    letterSpacing: ".4px",
    transform: hovered && !disabled ? "translateY(-1px)" : "translateY(0)",
    ...style,
  };

  const variants = {
    primary: {
      background: `linear-gradient(135deg, ${c}, ${c}ee)`,
      color: "#ffffff",
      border: `1px solid ${c}90`,
      fontWeight: 800,
      boxShadow: hovered && !disabled
        ? `0 4px 20px ${c}50`
        : `0 2px 10px ${c}25`,
    },
    ghost: {
      background: hovered && !disabled ? `${c}10` : "transparent",
      color: c,
      border: `1px solid ${c}50`,
      fontWeight: 700,
    },
    muted: {
      background: hovered && !disabled ? DS.bg3 : DS.bg2,
      color: DS.text,
      border: `1px solid ${DS.borderHi}`,
      fontWeight: 600,
    },
    danger: {
      background: hovered && !disabled ? `${DS.danger}22` : `${DS.danger}12`,
      color: DS.danger,
      border: `1px solid ${DS.danger}40`,
      fontWeight: 700,
    },
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ ...base, ...variants[variant] }}
    >
      {children}
    </button>
  );
}