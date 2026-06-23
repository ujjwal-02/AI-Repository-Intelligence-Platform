import React from "react";
import { useDS } from "../../constants/designSystem";
import SectionLabel from "../common/SectionLabel";

export default function QADoc({ qa }) {
  const DS = useDS();
  return (
    <div>
      <SectionLabel>QA Validation & Regression scope</SectionLabel>
      <div style={{marginBottom:20}}>
        <h4 style={{fontFamily:DS.displayFont,fontSize:13,color:DS.text,marginBottom:8}}>🎯 High-Priority Test Points</h4>
        {qa.testPoints.map(tp => (
          <div key={tp.ticket} style={{marginBottom:12}}>
            <div style={{fontFamily:DS.monoFont,fontSize:11,color:DS.accent,fontWeight:700}}>{tp.ticket} Test Scope:</div>
            <ul style={{margin:"4px 0 0 16px",padding:0,fontSize:11,color:DS.textDim}}>
              {tp.points.map((p,i) => <li key={i} style={{marginBottom:3}}>{p}</li>)}
            </ul>
          </div>
        ))}
      </div>

      <div style={{marginBottom:20,borderTop:`1px solid ${DS.border}`,paddingTop:16}}>
        <h4 style={{fontFamily:DS.displayFont,fontSize:13,color:DS.text,marginBottom:8}}>⚠️ Regression Scope</h4>
        <ul style={{margin:"4px 0 0 16px",padding:0,fontSize:11,color:DS.textDim}}>
          {qa.regressionScope.map((s,i) => <li key={i} style={{marginBottom:3}}>{s}</li>)}
        </ul>
      </div>

      <div style={{borderTop:`1px solid ${DS.border}`,paddingTop:16}}>
        <h4 style={{fontFamily:DS.displayFont,fontSize:13,color:DS.text,marginBottom:8}}>✅ Sign-off Checklist</h4>
        {qa.checklist.map((chk,i) => (
          <div key={i} style={{display:"flex",alignItems:"center",gap:8,fontSize:11,color:DS.text,marginBottom:6}}>
            <input type="checkbox" defaultChecked style={{cursor:"pointer"}} />
            <span>{chk}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
