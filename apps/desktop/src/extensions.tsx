import React,{useEffect,useState} from "react";
export interface CatalogItem {id:string;name:string;category:string;description:string;status:string}
export function ExtensionManager(){
 const [items,setItems]=useState<CatalogItem[]>([]),[query,setQuery]=useState(""),[category,setCategory]=useState("All"),[state,setState]=useState("Loading catalog…");
 useEffect(()=>{let active=true;window.witflag.extensionCatalog().then(data=>{if(active){setItems(data);setState("");}},()=>{if(active)setState("Catalog unavailable");});return()=>{active=false;};},[]);
 const visible=items.filter(i=>(category==="All"||i.category===category)&&[i.name,i.description].join(" ").toLowerCase().includes(query.toLowerCase()));
 return <section className="extensions"><h2>Extensions</h2><p>Local capability catalog — no external packages installed by this screen.</p><div className="extension-filters"><input aria-label="Search extensions" placeholder="Search extensions" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Category" value={category} onChange={e=>setCategory(e.target.value)}>{["All",...new Set(items.map(i=>i.category))].map(c=><option key={c}>{c}</option>)}</select></div><p role="status">{state||visible.length+" entries"}</p>{visible.map(i=><article key={i.id}><strong>{i.name}</strong><span>{i.category} · {i.status}</span><p>{i.description}</p></article>)}</section>;
}
