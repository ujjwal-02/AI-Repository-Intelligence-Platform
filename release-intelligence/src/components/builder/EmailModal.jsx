import React, { useState } from "react";
import { useDS } from "../../constants/designSystem";
import Card from "../common/Card";
import Btn from "../common/Btn";

export default function EmailModal({ onConfirm, onSkip }) {
  const DS = useDS();
  const [email, setEmail] = useState("");
  return (
    <div style={{position:"fixed",inset:0,background:"rgba(15, 42, 74, 0.6)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100}}>
      <Card style={{padding:30,width:370,animation:"fadein .2s ease", border:`1px solid ${DS.borderHi}`}}>
        <div style={{fontFamily:DS.displayFont,fontWeight:800,fontSize:17,color:DS.text,marginBottom:8}}>📧 Email Notifications</div>
        <p style={{fontSize:12,color:DS.textDim,marginBottom:18}}>Notified on: pipeline start, each build start/success/failure. Via EmailJS free tier (200/mo).</p>
        <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="your@email.com"
          style={{width:"100%",background:DS.bg0,border:`1px solid ${DS.borderHi}`,borderRadius:8,padding:"9px 13px",color:DS.text,fontFamily:DS.monoFont,fontSize:12,outline:"none",marginBottom:16}} />
        <div style={{display:"flex",gap:9,justifyContent:"flex-end"}}>
          <Btn variant="muted" small onClick={onSkip}>Skip</Btn>
          <Btn small onClick={()=>onConfirm(email)} disabled={!email.includes("@")}>Confirm →</Btn>
        </div>
        <p style={{marginTop:14,fontSize:10,color:DS.textMuted,borderTop:`1px solid ${DS.border}`,paddingTop:12}}>
          Fill EMAIL_CONFIG in source: serviceId, templateId, publicKey from emailjs.com.<br/>
          Template vars: {"{{to_email}} {{module}} {{event}} {{version}} {{build_id}}"}
        </p>
      </Card>
    </div>
  );
}
