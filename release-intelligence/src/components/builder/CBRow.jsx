import React from "react";
import { useDS } from "../../constants/designSystem";
import Dot from "../common/Dot";
import Tag from "../common/Tag";

function relativeTime(iso) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString();
}

export default function CBRow({ cb, selected, onSelect, color, releaseOnly, currentVersion, isRecommended }) {
  const DS = useDS();
  const isCurrent = currentVersion && cb.tag === currentVersion;
  return (
    <div onClick={() => onSelect(cb.id)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(cb.id) } }} aria-pressed={selected} style={{
      display: "flex", alignItems: "center", gap: 9, padding: "9px 12px", borderRadius: 7, cursor: "pointer",
      border: selected ? `1.5px solid ${releaseOnly ? DS.gold : color}` : (isCurrent ? `1.5px solid ${DS.green}` : `1px solid ${DS.border}`),
      background: selected ? (releaseOnly ? `${DS.gold}0f` : `${color}0a`) : (isCurrent ? `${DS.green}0a` : DS.bg0),
      transition: "all .15s", fontSize: 11, marginBottom: 5, position: "relative", overflow: "hidden",
    }}>
      {releaseOnly && <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1.5, background: `linear-gradient(90deg,${DS.gold},${DS.gold}00)` }} />}
      <Dot status={cb.status} />
      <span style={{ color: releaseOnly ? DS.gold : DS.text, fontWeight: 700, fontFamily: DS.monoFont }}>{cb.tag}</span>
      {isCurrent && <Tag color={DS.green}>CURRENT</Tag>}
      {isRecommended && !isCurrent && <Tag color={DS.accent}>RECOMMENDED</Tag>}
      {cb.isRelease && <Tag color={DS.gold}>RELEASE</Tag>}
      <span style={{ color: DS.textMuted, fontFamily: DS.monoFont, fontSize: 10 }}>{cb.commit}</span>
      <span style={{ marginLeft: "auto", color: DS.textDim, cursor:"help" }} title={formatDate(cb.ts)}>{relativeTime(cb.ts)}</span>
      {(selected || isCurrent) && <span style={{ color: isCurrent ? DS.green : (releaseOnly ? DS.gold : color), fontWeight: 900 }}>{selected ? "✓" : ""}</span>}
    </div>
  );
}