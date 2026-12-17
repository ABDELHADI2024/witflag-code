import React,{useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import "./style.css";
import {EditDraft} from "./edit-draft";
import {BrowserPreview} from "./browser-preview";
import {MemoryCenter} from "./memory-center";
import {AgentStudio} from "./agent-studio";
import {MissionControl} from "./mission-control";
import {ExtensionManager} from "./extensions";
import type {CatalogItem} from "./extensions";
import {EventBus, NotificationCenter, loadSettings, saveSettings, applyAccessibility, defaultShortcuts, matchShortcut} from "./app-core";
import type {AppSettings, Notification} from "./app-core";
import type {Plan} from "../../../packages/missions/src/index.ts";
(self as any).MonacoEnvironment={getWorker:()=>new EditorWorker()};
declare global{interface Window{witflag:{extensionCatalog():Promise<CatalogItem[]>;openWorkspace():Promise<string|null>;listFiles():Promise<string[]>;search(query:string):Promise<{matches:{path:string;line:number}[];skipped:number;truncated:boolean}>;readFile(name:string):Promise<string>;saveDraft(name:string,replacement:string):Promise<{checkpoint:string;status:"verified"}>;gitQuery(query:"status"|"diff"|"staged"|"log"|"branches"):Promise<{query:string;output:string}>;setProviderKey(providerId:string,key:string,endpoint:string):Promise<{configured:boolean;endpoint?:string}>;providerKeyStatus(providerId:string):Promise<{configured:boolean;endpoint?:string}>;deleteProviderKey(providerId:string):Promise<{configured:boolean}>;providerBudget(providerId:string):Promise<{costMicros:number;tokens:number}|undefined>;providerChat(payload:string|{prompt:string;providerId:string;modelId:string;endpoint?:string}):Promise<{text:string;usage?:{inputTokens:number;outputTokens:number}}>;chatStart(payload:{chatId:string;prompt?:string;messages?:ChatMessage[];providerId:string;modelId:string;endpoint?:string;pricing?:{inputMicrosPerMillion:number;outputMicrosPerMillion:number}}):Promise<{chatId:string}>;providerUsage():Promise<any>;chatCancel(chatId:string):Promise<{cancelled:boolean}>;onChatEvent(cb:(data:{chatId:string;event:{type:"text";text:string}|{type:"usage";inputTokens:number;outputTokens:number}|{type:"tool";toolId:string;status:"started"|"returned"|"failed"}|{type:"continuity";from:{providerId:string;modelId:string};to:{providerId:string;modelId:string};reason:string;status:"switching"|"resumed"|"failed"}|{type:"done";text:string;usage?:{inputTokens:number;outputTokens:number;costMicros?:number|null;sessionCostMicros?:number|null;workspaceCostMicros?:number|null;unpricedRequests?:number};transcript?:ChatMessage[]}|{type:"error";message:string}})=>void):()=>void;providerCatalog():Promise<{providerId:string;modelId?:string;endpoint?:string}[]>;memoryAppend(input:{id:string;kind:"fact"|"decision"|"incident"|"summary";revision:string;sourceId:string;text:string;createdAt:number}):Promise<unknown>;memoryList(revision:string,limit:number):Promise<any[]>;missionSavePlan(plan:Plan):Promise<void>;missionLoad(missionId:string):Promise<any>;missionLoadLatest():Promise<any>;conversationLoad():Promise<{messages:ChatMessage[];route:{providerId:string;modelId:string};sequence:number}|undefined>;conversationSave(messages:ChatMessage[],providerId:string,modelId:string):Promise<{saved:boolean;sequence:number}>}}}
type ChatMessage=import("../../../packages/providers/src/index.ts").Message;
function App(){
 const [workspace,setWorkspace]=useState("No workspace"),[files,setFiles]=useState<string[]>([]),[file,setFile]=useState(""),[content,setContent]=useState(""),[error,setError]=useState(""),[view,setView]=useState("Editor"),[busy,setBusy]=useState(false);
 const [draftOpen,setDraftOpen]=useState(false);
 const [gitOutput,setGitOutput]=useState("");
 const [prompt,setPrompt]=useState(""),[chatReply,setChatReply]=useState(""),[providerKey,setProviderKey]=useState(""),[providerConfigured,setProviderConfigured]=useState(false),[storedEndpoint,setStoredEndpoint]=useState("");
 const [copiedKey,setCopiedKey]=useState("");
 async function copyTextDesktop(text:string,key:string){try{try{await navigator.clipboard.writeText(text);}catch{const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();const ok=document.execCommand("copy");ta.remove();if(!ok)throw Error("copy rejected");}setCopiedKey(key);}catch{setCopiedKey("");setError("Copy failed: clipboard unavailable.");}}
 function lastCodeBlock(text:string):string|null{const blocks=[...text.matchAll(/```[^\n]*\n([\s\S]*?)\n```/g)];return blocks.length?blocks[blocks.length-1][1]:null;}
 const [chatProviderId,setChatProviderId]=useState("synthetic"),[chatModelId,setChatModelId]=useState("fixture"),[chatEndpoint,setChatEndpoint]=useState("");
 const [history,setHistory]=useState<ChatMessage[]>([]),[streaming,setStreaming]=useState(false),[tokenNote,setTokenNote]=useState(""),[continuityNote,setContinuityNote]=useState("");
 const [chatImages,setChatImages]=useState<NonNullable<ChatMessage["images"]>>([]);
 const [inputRate,setInputRate]=useState(""),[outputRate,setOutputRate]=useState("");
 async function attachImages(files:FileList|null){
  if(!files?.length)return;
  if(chatProviderId==="synthetic"){setError("Images require a configured multimodal provider.");return;}
  const selected=Array.from(files);
  if(chatImages.length+selected.length>4||selected.some(file=>!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size<1||file.size>2097152)){setError("Attach up to four PNG, JPEG or WEBP images (2 MiB each).");return;}
  try{
   const images=await Promise.all(selected.map(async file=>{const bytes=new Uint8Array(await file.arrayBuffer());let binary="";for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return {mediaType:file.type as "image/png"|"image/jpeg"|"image/webp",data:btoa(binary)};}));
   setChatImages(old=>[...old,...images]);setError("");
  }catch{setError("Image could not be read.");}
 }
 const activeChat=useRef<string>("");
 const [tabs,setTabs]=useState<string[]>([]),[assistant,setAssistant]=useState(true),[panel,setPanel]=useState("None");
  const [query,setQuery]=useState(""),[results,setResults]=useState<{path:string;line:number}[]>([]),[searchNote,setSearchNote]=useState("");
  const busRef=useRef(new EventBus());
  const notifyRef=useRef(new NotificationCenter());
  const [notifications,setNotifications]=useState<Notification[]>([]);
  const [settings,setSettings]=useState<AppSettings>(()=>loadSettings());
  useEffect(()=>{const off=notifyRef.current.subscribe(setNotifications);return off;},[]);
  useEffect(()=>{applyAccessibility(settings,document.documentElement);saveSettings(settings);},[settings]);
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      const sc=matchShortcut(defaultShortcuts,e);
      if(!sc)return;
      if(sc.action==="search"){e.preventDefault();setView("Search");}
      else if(sc.action==="chat"){e.preventDefault();}
      else if(sc.action==="toggle-sidebar"){e.preventDefault();}
      else if(sc.action==="quick-open"){e.preventDefault();setView("Search");}
      else if(sc.action==="close-panel"){setDraftOpen(false);}
    };
    window.addEventListener("keydown",handler);
    return()=>window.removeEventListener("keydown",handler);
  },[]);
  const notify=(level:Notification["level"],message:string)=>{busRef.current.emit({type:"notify",level,message});notifyRef.current.push(level,message);};
 async function search(){setBusy(true);setResults([]);setSearchNote("");try{const r=await window.witflag.search(query);setResults(r.matches);setSearchNote(`${r.matches.length} matches · ${r.skipped} skipped${r.truncated?" · truncated":""}`);}catch{setSearchNote("Search failed");}finally{setBusy(false);}}
 async function gitQuery(query:"status"|"diff"|"staged"|"log"|"branches"){setBusy(true);setError("");try{const r=await window.witflag.gitQuery(query);setGitOutput(r.output||"(no output)");}catch{setError("Git query failed.");setGitOutput("");}finally{setBusy(false);}}
 // LOT 2: progressive streaming with real cancellation. Conversation history
 // is persisted inside the selected workspace and restored only for that workspace.
 async function sendChat(){
  if(!prompt.trim()||streaming)return;
  const userMsg:ChatMessage={role:"user",content:prompt,...(chatImages.length?{images:chatImages}:{})};
  const messages=[...history,userMsg],model=chatModelId.trim()||"default";
  const inRate=Number(inputRate),outRate=Number(outputRate);
  const pricing=inputRate.trim()&&outputRate.trim()&&Number.isFinite(inRate)&&Number.isFinite(outRate)&&inRate>=0&&outRate>=0?{inputMicrosPerMillion:Math.round(inRate*1000000),outputMicrosPerMillion:Math.round(outRate*1000000)}:undefined;
  setHistory(messages);setPrompt("");setChatImages([]);setChatReply("");setTokenNote("");setContinuityNote("");setStreaming(true);setError("");
  try{await window.witflag.conversationSave(messages,chatProviderId,model);}catch{setError("Conversation could not be saved; request was not sent.");setStreaming(false);return;}
  if(chatProviderId==="synthetic"){
   try{const r=await window.witflag.providerChat(prompt);const completed=[...messages,{role:"assistant" as const,content:r.text}];setChatReply(r.text);setHistory(completed);await window.witflag.conversationSave(completed,chatProviderId,model);}
   catch{setError("Chat failed: synthetic pipeline unavailable.");}
   finally{setStreaming(false);}
   return;
  }
  if(!chatEndpoint.trim()){setError("Endpoint required for a compatible provider.");setStreaming(false);return;}
  const chatId=crypto.randomUUID();activeChat.current=chatId;
  let usage:{inputTokens:number;outputTokens:number}|undefined,settled=false,off=()=>{};
  const finish=new Promise<string>((resolve,reject)=>{
   off=window.witflag.onChatEvent(data=>{
    if(!data||data.chatId!==chatId||settled)return;
    const ev=data.event;
    if(ev.type==="text")setChatReply(ev.text);
    else if(ev.type==="usage")usage={inputTokens:ev.inputTokens,outputTokens:ev.outputTokens};
    else if(ev.type==="tool")setTokenNote(`Tool ${ev.toolId}: ${ev.status}`);
    else if(ev.type==="continuity")setContinuityNote(`SMCE ${ev.status}: ${ev.from.providerId}/${ev.from.modelId} → ${ev.to.providerId}/${ev.to.modelId} · ${ev.reason}`);
    else if(ev.type==="done"){settled=true;off();const completed=ev.transcript??[...messages,{role:"assistant" as const,content:ev.text}];setChatReply(ev.text);setHistory(completed);if(ev.usage){const cost=ev.usage.costMicros===undefined||ev.usage.costMicros===null?"cost unpriced":`request ${(ev.usage.costMicros/1000000).toFixed(6)} USD`;const session=ev.usage.sessionCostMicros===undefined||ev.usage.sessionCostMicros===null?"session total incomplete":`session ${(ev.usage.sessionCostMicros/1000000).toFixed(6)} USD`;const workspaceCost=ev.usage.workspaceCostMicros===undefined||ev.usage.workspaceCostMicros===null?"workspace total incomplete":`workspace ${(ev.usage.workspaceCostMicros/1000000).toFixed(6)} USD`;setTokenNote(`tokens: ${ev.usage.inputTokens} in / ${ev.usage.outputTokens} out · ${cost} · ${session} · ${workspaceCost}`);}window.witflag.conversationSave(completed,chatProviderId,model).catch(()=>setError("Reply received but conversation history could not be saved."));resolve(ev.text);}
    else if(ev.type==="error"){settled=true;off();reject(new Error(ev.message));}
   });
  });
  try{
   await window.witflag.chatStart({chatId,messages,providerId:chatProviderId,modelId:model,endpoint:chatEndpoint.trim(),...(pricing?{pricing}:{})});
   await finish;
   if(usage)setTokenNote(`tokens: ${usage.inputTokens} in / ${usage.outputTokens} out`);
  }catch(e:any){
   if(!settled){settled=true;off();}
   if(String(e?.message||"").includes("cancelled"))setError("Chat cancelled.");
   else setError("Chat failed: route not approved, endpoint invalid or key missing.");
  }finally{setStreaming(false);activeChat.current="";}
 }
 function cancelChat(){if(activeChat.current)window.witflag.chatCancel(activeChat.current).catch(()=>{});}
 function newConversation(){if(streaming)return;setHistory([]);setChatReply("");setTokenNote("");setContinuityNote("");window.witflag.conversationSave([],chatProviderId,chatModelId.trim()||"default").catch(()=>setError("Could not clear persisted conversation."));}
 async function configureProvider(){
  const localServer=chatProviderId==="ollama"||chatProviderId==="lm-studio";
  if((!providerKey.trim()&&!localServer)||!chatProviderId.trim())return;
  if(chatProviderId!=="synthetic"&&!chatEndpoint.trim()){setError("Endpoint required to bind the key to an approved destination.");return;}
  try{
   const endpoint=chatProviderId==="synthetic"?"":new URL(chatEndpoint.trim()).origin;
   if(localServer&&!providerKey.trim()){setProviderConfigured(true);setStoredEndpoint(endpoint);setError("");return;}
   const r=await window.witflag.setProviderKey(chatProviderId,providerKey,endpoint);
   setProviderConfigured(r.configured);setStoredEndpoint(r.endpoint||"");setProviderKey("");
  }catch{setError("Provider key storage unavailable. Check the endpoint URL.");}
 }
 async function refreshKeyStatus(){try{const s=await window.witflag.providerKeyStatus(chatProviderId);setProviderConfigured(s.configured);setStoredEndpoint(s.endpoint||"");}catch{setProviderConfigured(false);setStoredEndpoint("");}}
 const host=useRef<HTMLDivElement>(null),editor=useRef<monaco.editor.IStandaloneCodeEditor|null>(null);
 useEffect(()=>{if(!host.current)return;const e=monaco.editor.create(host.current,{value:"",language:"plaintext",theme:"vs-dark",automaticLayout:true,readOnly:true});editor.current=e;return()=>{e.dispose();editor.current=null;};},[]);
 useEffect(()=>{editor.current?.setValue(content);},[content]);
 useEffect(()=>{refreshKeyStatus();},[chatProviderId]);
 async function open(){if(draftOpen)return;setBusy(true);setError("");try{const name=await window.witflag.openWorkspace();if(name){setWorkspace(name);setResults([]);setSearchNote("");setFile("");setContent("");setTabs([]);setFiles([]);setHistory([]);setChatReply("");setTokenNote("");setContinuityNote("");activeChat.current="";setStreaming(false);setFiles(await window.witflag.listFiles());const saved=await window.witflag.conversationLoad();if(saved){setHistory(saved.messages);setChatProviderId(saved.route.providerId);setChatModelId(saved.route.modelId);}const totals=await window.witflag.providerUsage().catch(()=>undefined);if(totals?.session){const t=totals.session;const cost=t.costMicros===null?"cost incomplete":(t.costMicros/1000000).toFixed(6)+" USD";setTokenNote(`Session usage: ${t.inputTokens} in / ${t.outputTokens} out · ${cost}`);}refreshKeyStatus();}}catch{setError("Workspace could not be opened.");}finally{setBusy(false);}}
 async function read(name:string){if(draftOpen)return;setBusy(true);setError("");try{const text=await window.witflag.readFile(name);setFile(name);setTabs(old=>old.includes(name)?old:[...old.slice(-11),name]);setContent(text);setView("Editor");}catch{setError("File could not be read.");}finally{setBusy(false);}}
   return <main><header><strong>WITFLAG CODE</strong><nav>{["Editor","Search","Agent Studio","Mission Control","Memory Center","Extensions","Browser","Settings"].map(v=><button key={v} disabled={draftOpen} onClick={()=>setView(v)} aria-pressed={view===v}>{v}</button>)}</nav><button disabled={busy||draftOpen} onClick={open}>Open workspace</button></header>{notifications.length>0&&<div className="notifications" role="status" aria-live="polite">{notifications.map(n=><div key={n.id} className={`notification notification-${n.level}`}><span>{n.message}</span><button aria-label="Dismiss notification" onClick={()=>notifyRef.current.dismiss(n.id)}>×</button></div>)}</div>}<section className="body"><div className="activity" aria-label="Activity shortcuts">{["Editor","Search","Agent Studio","Mission Control","Memory Center","Extensions","Browser","Settings"].map((v,i)=><button key={v} title={v} aria-label={v+" shortcut"} aria-pressed={view===v} disabled={draftOpen} onClick={()=>setView(v)}>{["▤","⌕","AI","▦","M","◇","◎","⚙"][i]}</button>)}</div><aside><div className="section-label">EXPLORER</div><h3>{workspace}</h3>{files.map(f=><button disabled={busy||draftOpen} key={f} onClick={()=>read(f)}>{f}</button>)}</aside><section className="center"><div className="tab">{view==="Editor"?(file||"Select a file"):view}</div>{view==="Settings"&&<div className="settings" aria-label="Settings"><h3>Settings</h3><label>Theme <select aria-label="Theme" value={settings.theme} onChange={e=>setSettings(s=>({...s,theme:e.target.value as AppSettings["theme"]}))}><option value="dark">Dark</option><option value="light">Light</option></select></label><label>Font size <input aria-label="Font size" type="number" min={10} max={24} value={settings.fontSize} onChange={e=>setSettings(s=>({...s,fontSize:Number(e.target.value)}))}/></label><label>Tab size <input aria-label="Tab size" type="number" min={1} max={8} value={settings.tabSize} onChange={e=>setSettings(s=>({...s,tabSize:Number(e.target.value)}))}/></label><label>Word wrap <input aria-label="Word wrap" type="checkbox" checked={settings.wordWrap} onChange={e=>setSettings(s=>({...s,wordWrap:e.target.checked}))}/></label><label>Minimap <input aria-label="Minimap" type="checkbox" checked={settings.minimap} onChange={e=>setSettings(s=>({...s,minimap:e.target.checked}))}/></label><h4>Accessibility</h4><label>High contrast <input aria-label="High contrast" type="checkbox" checked={settings.accessibility.highContrast} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,highContrast:e.target.checked}}))}/></label><label>Reduced motion <input aria-label="Reduced motion" type="checkbox" checked={settings.accessibility.reducedMotion} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,reducedMotion:e.target.checked}}))}/></label><label>Font scale <input aria-label="Font scale" type="number" min={0.8} max={2} step={0.1} value={settings.accessibility.fontScale} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,fontScale:Number(e.target.value)}}))}/></label><h4>Shortcuts</h4><ul>{defaultShortcuts.map(s=><li key={s.action}><kbd>{(s.ctrl?"Ctrl+":"")+(s.shift?"Shift+":"")+(s.alt?"Alt+":"")+s.key}</kbd> — {s.description}</li>)}</ul></div>}{view==="Editor"&&tabs.length>0&&<div className="file-tabs" aria-label="Open files">{tabs.map(t=><button key={t} disabled={busy||draftOpen} aria-pressed={file===t} onClick={()=>read(t)}>{t}</button>)}</div>}{view==="Editor"&&file&&!draftOpen&&<button disabled={busy} onClick={()=>setDraftOpen(true)}>Edit local draft</button>}<div ref={host} className="editor" style={{display:view==="Editor"&&!draftOpen?"block":"none"}}/>{draftOpen&&<EditDraft name={file} original={content} onClose={()=>setDraftOpen(false)} onSave={async replacement=>{await window.witflag.saveDraft(file,replacement);setContent(replacement);}}/>}{view==="Extensions"&&<ExtensionManager/>}{view==="Search"&&<div><input aria-label="Search query" value={query} onChange={e=>setQuery(e.target.value)}/><button disabled={busy||!query.trim()} onClick={search}>Search</button><p>{searchNote}</p>{results.map(r=><button disabled={busy||draftOpen} key={r.path+":"+r.line} onClick={()=>read(r.path)}>{r.path}:{r.line}</button>)}</div>}{view==="Mission Control"&&<MissionControl workspace={workspace}/>}{view==="Agent Studio"&&<AgentStudio workspace={workspace}/>} <span>{/* workspace scoped */}</span> {view==="Memory Center"&&<MemoryCenter key={workspace}/>} {view==="Browser"&&<BrowserPreview key={workspace}/>}{panel==="Terminal"&&<section className="bottom-panel"><strong>Git and terminal controls</strong><div className="git-controls">{(["status","diff","staged","log","branches"] as const).map(query=><button key={query} disabled={busy||workspace==="No workspace"} onClick={()=>gitQuery(query)}>{query}</button>)}</div><pre aria-label="Git output">{gitOutput||"Select a read-only Git query."}</pre></section>}{panel==="Browser"&&<section className="bottom-panel"><strong>Browser</strong><p>Autonomous operation remains blocked until network containment is verified.</p></section>}<div className="panel-toolbar">{["None","Terminal","Browser"].map(p=><button key={p} aria-pressed={panel===p} onClick={()=>setPanel(p)}>{p==="None"?"Hide panel":p}</button>)}<button aria-pressed={assistant} onClick={()=>setAssistant(v=>!v)}>AI panel</button></div></section>{assistant&&<section className="assistant-panel" aria-label="AI assistant"><div className="section-label">AI ASSISTANT</div><h3>Project assistant</h3><label>Provider<select value={chatProviderId} onChange={e=>{setChatProviderId(e.target.value);setInputRate("");setOutputRate("");if(e.target.value==="synthetic")setChatImages([]);}}><option value="synthetic">Synthetic fixture</option><option value="nvidia">NVIDIA compatible</option><option value="openai">OpenAI compatible</option><option value="anthropic">Anthropic Messages</option><option value="gemini">Google Gemini</option><option value="ollama">Ollama (local)</option><option value="lm-studio">LM Studio (local)</option><option value="custom">Custom (BYOK)</option></select></label><label>Model<input value={chatModelId} maxLength={128} onChange={e=>{setChatModelId(e.target.value);setInputRate("");setOutputRate("");}}/></label><label>Input price USD / 1M tokens<input type="number" min="0" max="1000000" step="0.000001" value={inputRate} onChange={e=>setInputRate(e.target.value)}/></label><small>Enter the provider’s current rates; costs remain unpriced when rates are blank.</small><label>Output price USD / 1M tokens<input type="number" min="0" max="1000000" step="0.000001" value={outputRate} onChange={e=>setOutputRate(e.target.value)}/></label>{chatProviderId!=="synthetic"&&<label>Endpoint<input value={chatEndpoint} maxLength={2048} placeholder={chatProviderId==="anthropic"?"https://api.anthropic.com/v1/messages":chatProviderId==="gemini"?"https://generativelanguage.googleapis.com/v1beta":chatProviderId==="ollama"?"http://localhost:11434/v1/chat/completions":chatProviderId==="lm-studio"?"http://localhost:1234/v1/chat/completions":"https://integrate.api.nvidia.com/v1/chat/completions"} onChange={e=>setChatEndpoint(e.target.value)}/></label>}<label>BYOK key (encrypted by OS, bound to the approved endpoint)<input type="password" autoComplete="off" maxLength={4096} value={providerKey} onChange={e=>setProviderKey(e.target.value)}/></label><div><button disabled={(!providerKey.trim()&&chatProviderId!=="ollama"&&chatProviderId!=="lm-studio")||(chatProviderId!=="synthetic"&&!chatEndpoint.trim())} onClick={configureProvider}>Store encrypted key</button><button disabled={!providerConfigured} onClick={async()=>{await window.witflag.deleteProviderKey(chatProviderId);setProviderConfigured(false);setStoredEndpoint("");}}>Delete key</button></div><small>{(chatProviderId==="ollama"||chatProviderId==="lm-studio")?"Local endpoint ready; key optional":providerConfigured?("Encrypted key configured"+(storedEndpoint?" for "+storedEndpoint:"")):"No key stored"}</small><textarea aria-label="AI prompt" maxLength={32768} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={chatProviderId==="synthetic"?"Synthetic chat prompt":"Chat prompt (streams from the approved provider route)"}/><label>Images (PNG/JPEG/WEBP, up to 2 MiB each)<input aria-label="Attach images" type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={streaming||chatProviderId==="synthetic"} onChange={e=>{void attachImages(e.currentTarget.files);e.currentTarget.value="";}}/></label>{chatImages.length>0&&<div aria-label="Image attachments">{chatImages.map((image,index)=><span key={index}>{image.mediaType} · {(image.data.length*3/4/1024).toFixed(0)} KiB <button type="button" disabled={streaming} onClick={()=>setChatImages(old=>old.filter((_,i)=>i!==index))}>Remove image {index+1}</button></span>)}</div>}<div>{history.length>0&&<button disabled={streaming} onClick={newConversation}>New conversation</button>}{streaming&&<button onClick={cancelChat}>Cancel</button>}<button disabled={streaming||!prompt.trim()||(chatProviderId!=="synthetic"&&!chatEndpoint.trim())} onClick={sendChat}>{streaming?"Streaming…":(chatProviderId==="synthetic"?"Send synthetic chat":"Send chat via provider")}</button></div><pre role="status">{chatReply}</pre>{chatReply&&<div className="copy-actions"><button onClick={()=>void copyTextDesktop(chatReply,"last")}>{copiedKey==="last"?"Copied ✓":"Copy response"}</button>{lastCodeBlock(chatReply)&&<button onClick={()=>void copyTextDesktop(lastCodeBlock(chatReply)!,"code")}>{copiedKey==="code"?"Copied ✓":"Copy code"}</button>}</div>}{history.filter(m=>m.role==="assistant").map((m,i)=><div key={i} className="copy-actions"><button onClick={()=>void copyTextDesktop(m.content,`hist-${i}`)}>{copiedKey===`hist-${i}`?"Copied ✓":"Copy response"}</button></div>)}<small>{tokenNote}</small>{continuityNote&&<div role="status" aria-label="SMCE continuity">{continuityNote}</div>}<small>Each provider route requires explicit approval and each key is bound to its approved destination. Recorded usage is observational, not a billing guarantee.</small></section>}</section><footer>{error||"Read-only preview · runtime verification pending"}</footer></main>;
}
createRoot(document.getElementById("root")!).render(<App/>);
