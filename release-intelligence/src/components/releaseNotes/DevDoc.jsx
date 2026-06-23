import { getModuleColor } from "../../utils/helpers";
import { useDS } from "../../constants/designSystem";
import { MODULE_META } from "../../constants/moduleMeta";
import SectionLabel from "../common/SectionLabel";
import ModuleIcon from "../common/ModuleIcon";

export default function DevDoc({ notes }) {
  const DS = useDS();
  return (
    <div>
      <SectionLabel>AI-Generated Release Notes</SectionLabel>
      {Object.entries(notes).map(([modKey, note]) => (
        <div key={modKey} style={{marginBottom:24,borderBottom:`1px solid ${DS.border}`,paddingBottom:16}}>
          <div style={{fontFamily:DS.displayFont,fontWeight:800,fontSize:14,color:getModuleColor(modKey),marginBottom:8,display:"flex",alignItems:"center",gap:6}}>
            <ModuleIcon name={MODULE_META[modKey]?.icon} sx={{fontSize:14}} />
            <span>{MODULE_META[modKey]?.label || modKey} Module</span>
          </div>
          <pre style={{whiteSpace:"pre-wrap",fontFamily:DS.monoFont,fontSize:11,background:DS.bg0,padding:14,borderRadius:8,color:DS.text,border:`1px solid ${DS.border}`, lineHeight: 1.6}}>{note}</pre>
        </div>
      ))}
    </div>
  );
}
