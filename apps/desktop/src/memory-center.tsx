import React,{useState} from "react";
type MemoryRecord={id:string;kind:"fact"|"decision"|"incident"|"summary";text:string;revision:string;sourceId:string;scope:{visibility:string}};
export function MemoryCenter(){
 const [scope,setScope]=useState("all"),[kind,setKind]=useState<MemoryRecord["kind"]>("fact"),[query,setQuery]=useState("");
 const [revision,setRevision]=useState("local"),[text,setText]=useState(""),[records,setRecords]=useState<MemoryRecord[]>([]),[status,setStatus]=useState("No live records loaded");
 async function append(){if(!text.trim())return;try{await window.witflag.memoryAppend({id:crypto.randomUUID(),kind,revision,sourceId:"desktop-user",text:text.trim(),createdAt:Date.now()});setText("");await refresh()}catch{setStatus("Memory write denied")}}
 async function refresh(){try{const rows=await window.witflag.memoryList(revision,128); const filtered=rows.filter((r:MemoryRecord)=>scope==="all"||r.scope.visibility===scope).filter((r:MemoryRecord)=>r.kind===kind).filter((r:MemoryRecord)=>[r.text,r.id,r.sourceId].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())));setRecords(filtered);setStatus(filtered.length+" persistent records")}catch{setStatus("Memory unavailable")}}
 return <section className="memory-center"><h2>Memory Center</h2><p>Persistent SQLite project memory. Records are untrusted and are never sent automatically.</p>
 <div className="memory-grid">{["project"].map(s=><article key={s}><strong>{s} memory</strong><p>SQLite connected</p></article>)}</div>
 <div className="memory-filters"><label>Revision<input maxLength={512} value={revision} onChange={e=>setRevision(e.target.value)}/></label><label>Memory search<input maxLength={256} value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Memory scope<select value={scope} onChange={e=>setScope(e.target.value)}>{["all","agent","mission","project"].map(s=><option key={s}>{s}</option>)}</select></label><label>Memory kind<select value={kind} onChange={e=>setKind(e.target.value as MemoryRecord["kind"])}>{["fact","incident","decision","summary"].map(k=><option key={k}>{k}</option>)}</select></label></div>
 <label>New project memory<textarea maxLength={16384} value={text} onChange={e=>setText(e.target.value)}/></label><div className="memory-controls"><button disabled={!text.trim()} onClick={append}>Append memory</button><button onClick={refresh}>Refresh</button></div><p role="status">{status}</p>
 {records.map(r=><article key={r.id}><strong>{r.id} · {r.kind}</strong><p>{r.text}</p><small>{r.revision} · {r.sourceId}</small></article>)}
 </section>;
}
