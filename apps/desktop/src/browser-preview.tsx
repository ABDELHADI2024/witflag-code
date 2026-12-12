import React,{useEffect,useRef,useState} from "react";
const panels=["DOM","Screenshots","Console","Network","Tests","Security"] as const;
interface Tab{id:string;title:string;url:string;active:boolean}
export function BrowserPreview(){
  const [panel,setPanel]=useState<typeof panels[number]>("Security");
  const [sessionId,setSessionId]=useState<string|null>(null);
  const [status,setStatus]=useState<"disconnected"|"connecting"|"connected"|"error">("disconnected");
  const [error,setError]=useState("");
  const [paused,setPaused]=useState(false);
  const [controlPending,setControlPending]=useState(false);
  const [url,setUrl]=useState("");
  const [text,setText]=useState("");
  const [screenshot,setScreenshot]=useState<string|null>(null);
  const [mode,setMode]=useState<"Manual"|"Assisted">("Manual");
  const [tabs,setTabs]=useState<{id:string;title:string;url:string;active:boolean}[]>([]);
  const [activeTabId,setActiveTabId]=useState<string|null>(null);
  const img=useRef<HTMLImageElement|null>(null);
  async function launch(){setError("");setStatus("connecting");try{const sid=crypto.randomUUID();await window.witflag.browserLaunch(sid);setSessionId(sid);setStatus("connected");}catch(e){setStatus("error");setError(String(e));}}
  async function togglePause(){if(!sessionId||controlPending)return;setControlPending(true);setError("");try{if(paused)await window.witflag.browserResume(sessionId);else await window.witflag.browserPause(sessionId);setPaused(!paused);}catch(e){setError(String(e));}finally{setControlPending(false);}}
  async function close(){if(!sessionId)return;setError("");try{await window.witflag.browserClose(sessionId);setSessionId(null);setPaused(false);setStatus("disconnected");setText("");setScreenshot(null);setUrl("");setTabs([]);setActiveTabId(null);}catch(e){setError(String(e));}}
  async function navigate(){if(!sessionId||!url.trim())return;setError("");try{await window.witflag.browserAct(sessionId,{kind:"navigate",url:url.trim()},"human");setText("");}catch(e){setError(String(e));}}
  async function back(){if(!sessionId)return;setError("");try{await window.witflag.browserAct(sessionId,{kind:"back"},"human");setText("");}catch(e){setError(String(e));}}
  async function forward(){if(!sessionId)return;setError("");try{await window.witflag.browserAct(sessionId,{kind:"forward"},"human");setText("");}catch(e){setError(String(e));}}
  async function reload(){if(!sessionId)return;setError("");try{await window.witflag.browserAct(sessionId,{kind:"reload"},"human");setText("");}catch(e){setError(String(e));}}
  async function newTab(){if(!sessionId)return;setError("");try{const tabId=await window.witflag.browserNewTab(sessionId,"about:blank");setTabs(old=>[...old,{id:tabId,title:"New Tab",url:"about:blank",active:true}]);setActiveTabId(tabId);}catch(e){setError(String(e));}}
  async function closeTab(tabId:string){if(!sessionId)return;setError("");try{await window.witflag.browserCloseTab(sessionId,tabId);setTabs(old=>old.filter(t=>t.id!==tabId));if(activeTabId===tabId){const remaining=tabs.filter(t=>t.id!==tabId);setActiveTabId(remaining.length?remaining[0].id:null);}setError("");}catch(e){setError(String(e));}}
  async function switchTab(tabId:string){if(!sessionId)return;setError("");try{await window.witflag.browserSwitchTab(sessionId,tabId);setActiveTabId(tabId);setTabs(old=>old.map(t=>({...t,active:t.id===tabId})));}catch(e){setError(String(e));}}
  async function capture(){if(!sessionId)return;setError("");try{const b64=await window.witflag.browserScreenshot(sessionId);setScreenshot("data:image/png;base64,"+b64);const {text:t,errors}=await window.witflag.browserText(sessionId);setText(t);if(errors.length)setError("Erreurs page: "+errors.join(" | "));}catch(e){setError(String(e));}}
  return <section className="browser-preview" aria-label="Browser workspace">
  <h2>Browser workspace</h2>
  <div className="browser-toolbar">
    <button disabled={status==="connected"||status==="connecting"} onClick={launch}>{status==="connected"?"Déjà connecté":"Lancer le navigateur"}</button>
    <button disabled={status !== "connected"||controlPending} onClick={togglePause}>{paused?"Resume":"Pause"}</button>
    <button disabled={status !== "connected"||controlPending} onClick={close}>Stop</button>
    <span role="status">{status==="connected"?(paused?"Browser paused":"Browser connected"):status==="connecting"?"Connecting browser":status==="error"?"Error: "+error:"No live browser connected"}</span>
  </div>
  <div className="browser-tabs" style={{display:"flex",gap:"4px",padding:"4px",borderBottom:"1px solid #444"}}>
    {tabs.map(t=><div key={t.id} className={t.active?"active":""} style={{display:"flex",alignItems:"center",gap:"4px",padding:"4px 8px",background:t.active?"#333":"transparent",border:"1px solid #444",borderRadius:"4px 4px 0 0"}}><button disabled={paused||controlPending} onClick={()=>switchTab(t.id)}>{t.title.slice(0,30)}{t.url!=="about:blank"?" — "+t.url.slice(0,40):""}</button><button disabled={paused||controlPending} aria-label="Close tab" onClick={()=>closeTab(t.id)} style={{marginLeft:"4px",padding:"0 4px",background:"#444",border:"1px solid #555",borderRadius:"4px",cursor:"pointer"}}>✕</button></div>)}
    <button disabled={status!=="connected"||paused||controlPending} onClick={newTab} style={{padding:"4px 8px",background:"#333",border:"1px solid #555",borderRadius:"4px",cursor:"pointer"}}>New tab</button>
  </div>
  <div className="browser-toolbar">
    <label>URL <input aria-label="Browser address" disabled={status !== "connected"||paused||controlPending} value={url} onChange={e=>setUrl(e.target.value)}/></label>
    <button disabled={status !== "connected" || paused || controlPending || !url.trim()} onClick={navigate}>Navigate</button>
    <button disabled={status !== "connected"||paused||controlPending} onClick={back}>Back</button>
    <button disabled={status !== "connected"||paused||controlPending} onClick={forward}>Forward</button>
    <button disabled={status !== "connected"||paused||controlPending} onClick={reload}>Reload</button>
    <label>Mode <select disabled={status !== "connected"||paused||controlPending} value={mode} onChange={e=>setMode(e.target.value as any)}><option>Manual</option><option>Assisted</option></select></label>
    <button disabled={status !== "connected"||paused||controlPending} onClick={()=>window.witflag.browserMode(sessionId!,mode.toLowerCase() as any)}>Appliquer mode</button>
    <button disabled={status !== "connected"||paused||controlPending} onClick={capture}>Capture screenshot</button>
  </div>
  <div className="browser-viewport">
      {status !== "connected" && <p>No page loaded. Navigation is disabled.</p>}
      {status === "connected" && screenshot && img && (
        <>
          <img ref={img} src={screenshot} alt="Browser viewport" style={{maxWidth:"100%",maxHeight:"500px"}} />
          {screenshot && !img.current && (img.current = document.querySelector(".browser-viewport img"), null)}
        </>
      )}
    </div>
  <div className="browser-toolbar" aria-label="Browser inspectors">{panels.map(p=><button key={p} aria-pressed={panel===p} onClick={()=>setPanel(p)}>{p}</button>)}</div>
  <section className="browser-inspector" aria-label="Browser inspector"><h3>{panel} inspector</h3><p>{text?`Contenu extrait: ${text}`:panel==="Security"?"Autonomous operation blocked: redirect, DNS and network containment are not verified.":"No live observations available."}</p></section>
  </section>;
}
