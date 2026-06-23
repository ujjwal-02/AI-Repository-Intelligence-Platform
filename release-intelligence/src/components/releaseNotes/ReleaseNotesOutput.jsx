import React from "react";
import { useDS } from "../../constants/designSystem";
import { MODULE_META } from "../../constants/moduleMeta";
import { getModuleColor } from "../../utils/helpers";
import Card from "../common/Card";
import Btn from "../common/Btn";
import Tag from "../common/Tag";
import SectionLabel from "../common/SectionLabel";
import DevDoc from "./DevDoc";
import QADoc from "./QADoc";
import ModuleIcon from "../common/ModuleIcon";

export default function ReleaseNotesOutput({ results, setResults }) {
  const DS = useDS();
  return (
    <div style={{animation:"fadein .3s ease"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
        <div>
          <h2 style={{fontFamily:DS.displayFont,fontWeight:900,fontSize:18,color:DS.text}}>Analysis Complete</h2>
          <p style={{color:DS.textDim,fontSize:11}}>Extracted {Object.keys(results.tickets).length} tickets from {results.commits.length} commits.</p>
        </div>
        <div style={{display:"flex",gap:10}}>
          <Btn variant="muted" small onClick={() => setResults(null)}>← Run Another</Btn>
          <Btn color={DS.green} small onClick={() => alert("Notes Exported!")}>Export Notes 🚀</Btn>
        </div>
      </div>

      <div style={{display:"flex",gap:20}}>
        {/* Sidebar Tabs */}
        <div style={{flex:"0 0 220px",display:"flex",flexDirection:"column",gap:8}}>
          {[
            { id: "notes", label: "Release Notes", icon: "📝" },
            { id: "qa", label: "QA Report", icon: "🧪" },
            { id: "tickets", label: "Jira Tickets", icon: "🎫" },
            { id: "impact", label: "Module Impact", icon: "🧩" },
            { id: "commits", label: "Git Commits", icon: "📥" },
            { id: "confluence", label: "Confluence Specs", icon: "🔗" }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setResults(r => ({ ...r, activeTab: t.id }))}
              style={{
                background: results.activeTab === t.id ? `${DS.accent}12` : "none",
                border: `1px solid ${results.activeTab === t.id ? DS.accent : DS.border}`,
                color: results.activeTab === t.id ? DS.accent : DS.textDim,
                borderRadius: 8, padding: "12px 14px", textAlign: "left", cursor: "pointer",
                fontFamily: DS.displayFont, fontWeight: 700, fontSize: 12, transition: "all .15s"
              }}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content Area */}
        <Card style={{flex:1,padding:24,minHeight:400}}>
          {/* Tab 1: Notes */}
          {results.activeTab === "notes" && (
            <DevDoc notes={results.notes} />
          )}

          {/* Tab 2: QA */}
          {results.activeTab === "qa" && (
            <QADoc qa={results.qa} />
          )}

          {/* Tab 3: Tickets */}
          {results.activeTab === "tickets" && (
            <div>
              <SectionLabel>Associated Jira Tickets</SectionLabel>
              <div style={{overflowX:"auto"}}>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,textAlign:"left"}}>
                  <thead>
                    <tr style={{borderBottom:`2px solid ${DS.border}`,color:DS.textDim}}>
                      <th style={{padding:"8px 10px"}}>Ticket ID</th>
                      <th style={{padding:"8px 10px"}}>Summary</th>
                      <th style={{padding:"8px 10px"}}>Type</th>
                      <th style={{padding:"8px 10px"}}>Priority</th>
                      <th style={{padding:"8px 10px"}}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(results.tickets).map(([id, t]) => (
                      <tr key={id} style={{borderBottom:`1px solid ${DS.border}`}}>
                        <td style={{padding:"10px 10px",fontFamily:DS.monoFont,color:DS.accent,fontWeight:700}}>{id}</td>
                        <td style={{padding:"10px 10px",color:DS.text}}>{t.summary}</td>
                        <td style={{padding:"10px 10px"}}><Tag color={t.type==="Bug"?DS.red:DS.purple}>{t.type}</Tag></td>
                        <td style={{padding:"10px 10px"}}><Tag color={t.priority==="High"?DS.orange:DS.textDim}>{t.priority}</Tag></td>
                        <td style={{padding:"10px 10px"}}><Tag color={t.status==="Done"?DS.green:DS.orange}>{t.status}</Tag></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 4: Impact */}
          {results.activeTab === "impact" && (
            <div>
              <SectionLabel>Impact Analysis by Module</SectionLabel>
              <div style={{display:"flex",flexDirection:"column",gap:14}}>
                {Object.entries(results.impact).map(([modKey, tks]) => (
                  <div key={modKey} style={{background:DS.bg2,border:`1px solid ${DS.border}`,borderRadius:8,padding:14}}>
                    <div style={{fontFamily:DS.displayFont,fontWeight:800,fontSize:13,color:getModuleColor(modKey),marginBottom:8,display:"flex",alignItems:"center",gap:6}}>
                      <ModuleIcon name={MODULE_META[modKey]?.icon} sx={{fontSize:13}} />
                      <span>{MODULE_META[modKey]?.label || modKey} Module ({tks.length} tickets)</span>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:6}}>
                      {tks.map(t => (
                        <div key={t.ticket} style={{fontSize:11,display:"flex",gap:8}}>
                          <span style={{fontFamily:DS.monoFont,color:DS.textDim,fontWeight:700}}>[{t.ticket}]</span>
                          <span style={{color:DS.text}}>{t.summary}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 5: Commits */}
          {results.activeTab === "commits" && (
            <div>
              <SectionLabel>Bitbucket Commit History</SectionLabel>
              <div style={{display:"flex",flexDirection:"column",gap:10}}>
                {results.commits.map(c => (
                  <div key={c.hash} style={{borderBottom:`1px solid ${DS.border}`,paddingBottom:8,fontSize:11}}>
                    <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                      <span style={{fontFamily:DS.monoFont,color:DS.accent,fontWeight:700}}>{c.hash}</span>
                      <span style={{color:DS.textDim}}>{c.author} · {c.date}</span>
                    </div>
                    <div style={{color:DS.text,fontFamily:DS.monoFont}}>{c.message}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 6: Confluence */}
          {results.activeTab === "confluence" && (
            <div>
              <SectionLabel>Confluence Specs & Links</SectionLabel>
              <div style={{display:"flex",flexDirection:"column",gap:14}}>
                {Object.entries(results.confluence).map(([t, links]) => (
                  <div key={t}>
                    <div style={{fontFamily:DS.monoFont,fontWeight:700,fontSize:12,color:DS.text,marginBottom:6}}>{t} Specifications:</div>
                    <div style={{display:"flex",flexDirection:"column",gap:6,marginLeft:10}}>
                      {links.map((l,i) => (
                        <a key={i} href={l.url} target="_blank" rel="noreferrer" style={{color:DS.accent,fontSize:11,textDecoration:"none",display:"inline-flex",alignItems:"center",gap:4}}>
                          <span>🔗</span> <span>{l.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
