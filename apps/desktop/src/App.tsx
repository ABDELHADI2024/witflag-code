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
import {EventBus, NotificationCenter, loadSettings, saveSettings, applyAccessibility, defaultShortcuts, matchShortcut} from "./app-core";
import type {AppSettings, Notification} from "./app-core";
import type {Plan} from "../../../packages/missions/src/index.ts";
import type {AgentInstance, DesktopTaskPlan, TaskPlanSummary, PlanLevel, TaskProgress} from "./types/witflag";
import {AgentManager} from "./components/agents/AgentManager";
import {TaskPanel} from "./components/tasks/TaskPanel";
(self as any).MonacoEnvironment={getWorker:()=>new EditorWorker()};
type ChatMessage=import("../../../packages/providers/src/index.ts").Message;
const ZERO_TASK_PROGRESS:TaskProgress={total:0,succeeded:0,failed:0,running:0,pending:0,blocked:0,percent:0};
export function App(){
 const [workspace,setWorkspace]=useState("No workspace"),[files,setFiles]=useState<string[]>([]),[file,setFile]=useState(""),[content,setContent]=useState(""),[error,setError]=useState(""),[view,setView]=useState("Editor"),[busy,setBusy]=useState(false);
 const [draftOpen,setDraftOpen]=useState(false);
 const [gitOutput,setGitOutput]=useState("");
 const [prompt,setPrompt]=useState(""),[chatReply,setChatReply]=useState(""),[providerKey,setProviderKey]=useState(""),[providerConfigured,setProviderConfigured]=useState(false),[storedEndpoint,setStoredEndpoint]=useState("");
const [copiedKey,setCopiedKey]=useState("");
async function copyTextDesktop(text:string,key:string){try{try{await navigator.clipboard.writeText(text);}catch{const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);ta.select();const ok=document.execCommand("copy");ta.remove();if(!ok)throw Error("copy rejected");}setCopiedKey(key);}catch{setCopiedKey("");setError("Copy failed: clipboard unavailable.");}}
const [taskPlans,setTaskPlans]=useState<TaskPlanSummary[]>([]);
const [currentPlan,setCurrentPlan]=useState<DesktopTaskPlan|null>(null);
const [taskPanelExpanded,setTaskPanelExpanded]=useState<string|null>(null);
const [confirmTaskDelete,setConfirmTaskDelete]=useState<string|null>(null);
// Agent registry state (M07-FIX-001): instances live in the main process,
// hydrated through agentList and kept fresh through agent events.
const [agents,setAgents]=useState<Map<string,AgentInstance>>(new Map());
const [agentsLoading,setAgentsLoading]=useState(true);
const [agentsError,setAgentsError]=useState("");
useEffect(()=>{
 const off=window.witflag.onTaskEvent(data=>{
  const progress="progress" in data?data.progress:undefined;
  if(data.type==="plan-created"||data.type==="plan-updated"||data.type==="plan-started"||data.type==="plan-paused"||data.type==="plan-resumed"||data.type==="plan-cancelled"||data.type==="plan-failed"){
   setTaskPlans(old=>{
    const found=old.find(x=>x.id===data.planId);
    if(found){
     if(progress)found.progress=progress;
     if(data.type==="plan-updated"&&"status" in data&&data.status)found.status=data.status;
     return old;
    }
    if(data.type==="plan-created")old.push({id:data.planId,goal:"",status:"draft",progress:progress??ZERO_TASK_PROGRESS});
    return old;
   });
   // Keep the current plan's status in sync so the execution controls
   // (Start/Pause/Resume/Cancel) reflect the real runner state.
   setCurrentPlan(old=>{
    if(!old||old.id!==data.planId)return old;
    let status=old.status;
    if(data.type==="plan-started"||data.type==="plan-resumed")status="running";
    else if(data.type==="plan-paused")status="paused";
    else if(data.type==="plan-cancelled")status="cancelled";
    else if(data.type==="plan-failed")status="failed";
    else if(data.type==="plan-updated"&&"status" in data&&data.status)status=data.status;
    else if(data.type==="plan-created"&&data.plan)status=data.plan.status;
    return status===old.status?old:{...old,status};
   });
  }
  if(data.type==="plan-confirmed"||data.type==="plan-unconfirmed"){
   const status=data.type==="plan-confirmed"?"confirmed":"draft";
   setCurrentPlan(old=>old&&old.id===data.planId?{...old,status}:old);
  }
  if(data.type==="task-started"||data.type==="task-updated"||data.type==="task-retried"){
   setCurrentPlan(old=>{
    if(!old||old.id!==data.planId)return old;
    const tasks=[...old.tasks];
    const idx=tasks.findIndex(t=>t.id===data.taskId);
    if(idx>=0)tasks[idx]={...tasks[idx],state:data.state??tasks[idx].state,error:data.error??tasks[idx].error,result:data.result??tasks[idx].result};
    return {...old,tasks};
   });
   if(progress)setTaskPlans(old=>old.map(x=>x.id===data.planId?{...x,progress}:x));
  }
  if(data.type==="task-edited"||data.type==="task-reordered"||data.type==="plan-regenerated"){
   window.witflag.taskPlanLoad(data.planId).then(r=>{setCurrentPlan(old=>old&&old.id===r.id?r.plan:old);if(progress)setTaskPlans(old=>old.map(x=>x.id===r.id?{...x,progress}:x));}).catch(()=>{});
  }
  if(data.type==="task-deleted"){
   setCurrentPlan(old=>old&&old.id===data.planId?{...old,tasks:old.tasks.filter(t=>t.id!==data.taskId)}:old);
  }
 });
 return off;
},[]);
useEffect(()=>{window.witflag.taskPlansSubscribe?.();},[]);
async function taskNew(goal:string,level:PlanLevel="medium"){try{const r=await window.witflag.taskPlanCreate({goal,level,tasks:[]});setCurrentPlan({id:r.id,goal,level,status:"draft",tasks:[],createdAt:new Date().toISOString()});setTaskPlans(old=>[...old.filter(x=>x.id!==r.id),{id:r.id,goal,status:"draft",progress:ZERO_TASK_PROGRESS}]);notify("info","Task plan created. Add tasks, then Confirm.");}catch(e:unknown){notify("error","Plan creation failed: "+(e instanceof Error?e.message:String(e)));}}
async function taskAdd(title:string,agent="executor"){if(!currentPlan)return;const tasks=[...currentPlan.tasks,{id:"t"+(currentPlan.tasks.length+1),title,agent,state:"pending" as const,dependencies:[]}];setCurrentPlan({...currentPlan,tasks});try{await window.witflag.taskPlanCreate({id:currentPlan.id,goal:currentPlan.goal,level:currentPlan.level,tasks:tasks.map(t=>({id:t.id,title:t.title,agent:t.agent,dependencies:t.dependencies}))});}catch(e:unknown){notify("error","Failed to save task: "+(e instanceof Error?e.message:String(e)));}}
async function taskConfirm(){if(!currentPlan)return;try{await window.witflag.taskPlanConfirm(currentPlan.id);setCurrentPlan(old=>old?{...old,status:"confirmed"}:null);notify("info","Plan confirmed. Ready to Start.");}catch(e:any){notify("error","Confirm failed: "+e.message);}}
async function taskStart(){if(!currentPlan)return;try{await window.witflag.taskPlanStart(currentPlan.id);notify("info","Task Agent started.");}catch(e:any){notify("error","Start failed: "+e.message);}}
async function taskPause(){if(!currentPlan)return;try{await window.witflag.taskPlanPause(currentPlan.id);notify("info","Paused.");}catch(e:any){notify("error","Pause failed: "+e.message);}}
async function taskResume(){if(!currentPlan)return;try{await window.witflag.taskPlanResume(currentPlan.id);notify("info","Resumed.");}catch(e:any){notify("error","Resume failed: "+e.message);}}
async function taskCancel(){if(!currentPlan)return;try{await window.witflag.taskPlanCancel(currentPlan.id);notify("info","Cancelled.");}catch(e:any){notify("error","Cancel failed: "+e.message);}}
async function taskRetry(taskId:string){if(!currentPlan)return;try{await window.witflag.taskPlanRetry(currentPlan.id,taskId);notify("info","Task retried.");}catch(e:any){notify("error","Retry failed: "+e.message);}}
async function taskEditTitle(planId:string,taskId:string,newTitle:string){if(!newTitle.trim()){notify("error","Title required");return;}try{await window.witflag.taskPlanEdit(planId,taskId,{title:newTitle.trim()});notify("info","Task updated.");}catch(e:unknown){notify("error","Edit failed: "+(e instanceof Error?e.message:String(e)));}}
async function taskDelete(planId:string,taskId:string){try{await window.witflag.taskPlanDelete(planId,taskId);setCurrentPlan(old=>old?{...old,tasks:old.tasks.filter(t=>t.id!==taskId)}:null);notify("info","Task deleted.");}catch(e:unknown){notify("error","Delete failed: "+(e instanceof Error?e.message:String(e)));}}
async function taskReorder(planId:string,from:number,to:number){try{await window.witflag.taskPlanReorder(planId,from,to);notify("info","Task reordered.");}catch(e:any){notify("error","Reorder failed: "+e.message);}}
async function taskRegenerate(planId:string){if(!currentPlan)return;try{await window.witflag.taskPlanRegenerate(currentPlan.id,currentPlan.tasks);notify("info","Plan regenerated.");}catch(e:any){notify("error","Regenerate failed: "+e.message);}}
async function taskSave(planId:string){try{await window.witflag.taskPlanSave(planId);notify("info","Plan saved.");}catch(e:any){notify("error","Save failed: "+e.message);}}
async function taskLoadLatest(){try{const r=await window.witflag.taskPlanLoadLatest();setCurrentPlan(r.plan);notify("info","Latest plan restored.");}catch{/* no persisted plan yet; the empty state stays */}}
// Agent registry hydration (M07-FIX-001): initial list, then live events.
// Subscriptions are cleaned up on unmount; load errors are surfaced, not swallowed.
useEffect(()=>{
 let active=true;
 const off=window.witflag.onAgentEvent(data=>{
  if(!active)return;
  setAgents(old=>{
   const next=new Map(old);
   if(data.type==="agent-deleted")next.delete(data.agentId);
   else if("agent" in data)next.set(data.agent.id,data.agent);
   return next;
  });
 });
 window.witflag.agentSubscribe();
 window.witflag.agentList().then(list=>{
  if(!active)return;
  setAgents(old=>{
   const next=new Map(old);
   for(const item of list)next.set(item.id,{...(next.get(item.id)??{}),...item});
   return next;
  });
  setAgentsError("");
 }).catch((e:unknown)=>{if(active)setAgentsError("Agent registry unavailable: "+(e instanceof Error?e.message:String(e)));})
 .finally(()=>{if(active)setAgentsLoading(false);});
 return()=>{active=false;off();};
},[]);
async function agentCreate(input:{id?:string;role:string;specialty:string;provider:string;model:string}){
 const id=input.id??(input.role+"-"+input.specialty+"-"+Date.now().toString(36)).replace(/[^a-z0-9-]/g,"-");
 try{
  await window.witflag.agentCreate({id,role:input.role,specialty:input.specialty,provider:input.provider,model:input.model,tools:[],permissions:[],budget:0,context:{}});
  notify("info","Agent created.");
 }catch(e:unknown){notify("error","Create failed: "+(e instanceof Error?e.message:String(e)));}
}
async function agentConfigure(id:string,patch:{provider?:string;model?:string;budget?:number}){
 try{await window.witflag.agentConfigure(id,patch);notify("info","Agent configured.");}catch(e:unknown){notify("error","Configure failed: "+(e instanceof Error?e.message:String(e)));}
}
// Deletion is gated by an inline two-step confirmation in the UI (no native
// window.confirm: blocking native dialogs are unreliable under automation).
async function agentDelete(id:string){try{await window.witflag.agentDelete(id);notify("info","Agent deleted.");}catch(e:unknown){notify("error","Delete failed: "+(e instanceof Error?e.message:String(e)));}}
// M07-FIX-002: the main process allocates a guaranteed-unique id; the
// returned id is authoritative (a requested id may be re-suffixed on collision).
async function agentDuplicate(id:string){try{const r=await window.witflag.agentDuplicate(id,id+"-copy");notify("info","Agent duplicated as "+r.id+".");}catch(e:unknown){notify("error","Duplicate failed: "+(e instanceof Error?e.message:String(e)));}}
async function agentEnable(id:string){try{await window.witflag.agentEnable(id);notify("info","Agent enabled.");}catch(e:unknown){notify("error","Enable failed: "+(e instanceof Error?e.message:String(e)));}}
async function agentDisable(id:string){try{await window.witflag.agentDisable(id);notify("info","Agent disabled.");}catch(e:unknown){notify("error","Disable failed: "+(e instanceof Error?e.message:String(e)));}}
async function loadProviderModels(providerId:string):Promise<string[]>{
 if(providerId==="synthetic")return[];
 const routes=await window.witflag.providerCatalog();
 return routes.filter(r=>r.providerId===providerId&&r.modelId).map(r=>r.modelId as string);
}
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
 async function search(){setBusy(true);setResults([]);setSearchNote("");try{const r=await window.witflag.search(query);setResults(r.matches);setSearchNote(`${r.matches.length} matches Â· ${r.skipped} skipped${r.truncated?" Â· truncated":""}`);}catch{setSearchNote("Search failed");}finally{setBusy(false);}}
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
    else if(ev.type==="continuity")setContinuityNote(`SMCE ${ev.status}: ${ev.from.providerId}/${ev.from.modelId} â†’ ${ev.to.providerId}/${ev.to.modelId} Â· ${ev.reason}`);
    else if(ev.type==="done"){settled=true;off();const completed=ev.transcript??[...messages,{role:"assistant" as const,content:ev.text}];setChatReply(ev.text);setHistory(completed);if(ev.usage){const cost=ev.usage.costMicros===undefined||ev.usage.costMicros===null?"cost unpriced":`request ${(ev.usage.costMicros/1000000).toFixed(6)} USD`;const session=ev.usage.sessionCostMicros===undefined||ev.usage.sessionCostMicros===null?"session total incomplete":`session ${(ev.usage.sessionCostMicros/1000000).toFixed(6)} USD`;const workspaceCost=ev.usage.workspaceCostMicros===undefined||ev.usage.workspaceCostMicros===null?"workspace total incomplete":`workspace ${(ev.usage.workspaceCostMicros/1000000).toFixed(6)} USD`;setTokenNote(`tokens: ${ev.usage.inputTokens} in / ${ev.usage.outputTokens} out Â· ${cost} Â· ${session} Â· ${workspaceCost}`);}window.witflag.conversationSave(completed,chatProviderId,model).catch(()=>setError("Reply received but conversation history could not be saved."));resolve(ev.text);}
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
 async function open(){if(draftOpen)return;setBusy(true);setError("");try{const name=await window.witflag.openWorkspace();if(name){setWorkspace(name);setResults([]);setSearchNote("");setFile("");setContent("");setTabs([]);setFiles([]);setHistory([]);setChatReply("");setTokenNote("");setContinuityNote("");activeChat.current="";setStreaming(false);setFiles(await window.witflag.listFiles());const saved=await window.witflag.conversationLoad();if(saved){setHistory(saved.messages);setChatProviderId(saved.route.providerId);setChatModelId(saved.route.modelId);}const totals=await window.witflag.providerUsage().catch(()=>undefined);if(totals?.session){const t=totals.session;const cost=t.costMicros===null?"cost incomplete":(t.costMicros/1000000).toFixed(6)+" USD";setTokenNote(`Session usage: ${t.inputTokens} in / ${t.outputTokens} out Â· ${cost}`);}refreshKeyStatus();}}catch{setError("Workspace could not be opened.");}finally{setBusy(false);}}
 async function read(name:string){if(draftOpen)return;setBusy(true);setError("");try{const text=await window.witflag.readFile(name);setFile(name);setTabs(old=>old.includes(name)?old:[...old.slice(-11),name]);setContent(text);setView("Editor");}catch{setError("File could not be read.");}finally{setBusy(false);}}
   return <main><header><strong>WITFLAG CODE</strong><nav>{["Editor","Search","Agent Studio","Mission Control","Memory Center","Extensions","Browser","Settings","Tasks","Agents"].map(v=><button key={v} disabled={draftOpen} onClick={()=>setView(v)} aria-pressed={view===v}>{v}</button>)}</nav><button disabled={busy||draftOpen} onClick={open}>Open workspace</button></header>{notifications.length>0&&<div className="notifications" role="status" aria-live="polite">{notifications.map(n=><div key={n.id} className={`notification notification-${n.level}`}><span>{n.message}</span><button aria-label="Dismiss notification" onClick={()=>notifyRef.current.dismiss(n.id)}>Ã—</button></div>)}</div>}<section className="body"><div className="activity" aria-label="Activity shortcuts">{["Editor","Search","Agent Studio","Mission Control","Memory Center","Extensions","Browser","Settings"].map((v,i)=><button key={v} title={v} aria-label={v+" shortcut"} aria-pressed={view===v} disabled={draftOpen} onClick={()=>setView(v)}>{["â–¤","âŒ•","AI","â–¦","M","â—‡","â—Ž","âš™"][i]}</button>)}</div><aside><div className="section-label">EXPLORER</div><h3>{workspace}</h3>{files.map(f=><button disabled={busy||draftOpen} key={f} onClick={()=>read(f)}>{f}</button>)}</aside><section className="center"><div className="tab">{view==="Editor"?(file||"Select a file"):view}</div>{view==="Settings"&&<div className="settings" aria-label="Settings"><h3>Settings</h3><label>Theme <select aria-label="Theme" value={settings.theme} onChange={e=>setSettings(s=>({...s,theme:e.target.value as AppSettings["theme"]}))}><option value="dark">Dark</option><option value="light">Light</option></select></label><label>Font size <input aria-label="Font size" type="number" min={10} max={24} value={settings.fontSize} onChange={e=>setSettings(s=>({...s,fontSize:Number(e.target.value)}))}/></label><label>Tab size <input aria-label="Tab size" type="number" min={1} max={8} value={settings.tabSize} onChange={e=>setSettings(s=>({...s,tabSize:Number(e.target.value)}))}/></label><label>Word wrap <input aria-label="Word wrap" type="checkbox" checked={settings.wordWrap} onChange={e=>setSettings(s=>({...s,wordWrap:e.target.checked}))}/></label><label>Minimap <input aria-label="Minimap" type="checkbox" checked={settings.minimap} onChange={e=>setSettings(s=>({...s,minimap:e.target.checked}))}/></label><h4>Accessibility</h4><label>High contrast <input aria-label="High contrast" type="checkbox" checked={settings.accessibility.highContrast} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,highContrast:e.target.checked}}))}/></label><label>Reduced motion <input aria-label="Reduced motion" type="checkbox" checked={settings.accessibility.reducedMotion} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,reducedMotion:e.target.checked}}))}/></label><label>Font scale <input aria-label="Font scale" type="number" min={0.8} max={2} step={0.1} value={settings.accessibility.fontScale} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,fontScale:Number(e.target.value)}}))}/></label><h4>Shortcuts</h4><ul>{defaultShortcuts.map(s=><li key={s.action}><kbd>{(s.ctrl?"Ctrl+":"")+(s.shift?"Shift+":"")+(s.alt?"Alt+":"")+s.key}</kbd> â€” {s.description}</li>)}</ul></div>}{view==="Editor"&&tabs.length>0&&<div className="file-tabs" aria-label="Open files">{tabs.map(t=><button key={t} disabled={busy||draftOpen} aria-pressed={file===t} onClick={()=>read(t)}>{t}</button>)}</div>}{view==="Editor"&&file&&!draftOpen&&<button disabled={busy} onClick={()=>setDraftOpen(true)}>Edit local draft</button>}<div ref={host} className="editor" style={{display:view==="Editor"&&!draftOpen?"block":"none"}}/>{draftOpen&&<EditDraft name={file} original={content} onClose={()=>setDraftOpen(false)} onSave={async replacement=>{await window.witflag.saveDraft(file,replacement);setContent(replacement);}}/>}{view==="Extensions"&&<ExtensionManager/>}{view==="Search"&&<div><input aria-label="Search query" value={query} onChange={e=>setQuery(e.target.value)}/><button disabled={busy||!query.trim()} onClick={search}>Search</button><p>{searchNote}</p>{results.map(r=><button disabled={busy||draftOpen} key={r.path+":"+r.line} onClick={()=>read(r.path)}>{r.path}:{r.line}</button>)}</div>}{view==="Mission Control"&&<MissionControl workspace={workspace}/>}{view==="Agent Studio"&&<AgentStudio workspace={workspace}/>} <span>{/* workspace scoped */}</span> {view==="Memory Center"&&<MemoryCenter key={workspace}/>} {view==="Browser"&&<BrowserPreview key={workspace}/>}
{view==="Agents"&&<AgentManager agents={agents} loading={agentsLoading} error={agentsError} onCreate={agentCreate} onConfigure={agentConfigure} onDelete={agentDelete} onDuplicate={agentDuplicate} onEnable={agentEnable} onDisable={agentDisable} loadModels={loadProviderModels}/>} {view==="Tasks"&&<TaskPanel currentPlan={currentPlan} onNew={taskNew} onAdd={taskAdd} onConfirm={taskConfirm} onStart={taskStart} onPause={taskPause} onResume={taskResume} onCancel={taskCancel} onRetry={taskRetry} onEditTitle={(taskId,title)=>{if(currentPlan)void taskEditTitle(currentPlan.id,taskId,title);}} onDelete={(taskId)=>{if(currentPlan)void taskDelete(currentPlan.id,taskId);}} onSave={()=>{if(currentPlan)void taskSave(currentPlan.id);}} onLoadLatest={taskLoadLatest}/>}{panel==="Terminal"&&<section className="bottom-panel"><strong>Git and terminal controls</strong><div className="git-controls">{(["status","diff","staged","log","branches"] as const).map(query=><button key={query} disabled={busy||workspace==="No workspace"} onClick={()=>gitQuery(query)}>{query}</button>)}</div><pre aria-label="Git output">{gitOutput||"Select a read-only Git query."}</pre></section>}<aside className="tasks-panel" aria-label="Task Agent"><div className="tasks-header"><div><div className="tasks-title">TASKS</div><div className="tasks-sub">{currentPlan?(currentPlan.tasks.length+" total Â· "+currentPlan.tasks.filter(t=>t.state==="succeeded").length+" done Â· "+currentPlan.tasks.filter(t=>t.state==="running").length+" active Â· "+currentPlan.tasks.filter(t=>t.state==="blocked").length+" blocked Â· "+(currentPlan.tasks.length?Math.round(100*currentPlan.tasks.filter(t=>t.state==="succeeded").length/currentPlan.tasks.length):0)+"%"):"0 total"}</div></div><div className="tasks-actions"><button onClick={()=>taskNew("New goal","medium")}>New plan</button>{currentPlan&&currentPlan.status==="draft"&&<button onClick={taskConfirm}>Confirm</button>}{currentPlan&&currentPlan.status==="confirmed"&&<button onClick={taskStart}>Start</button>}{currentPlan&&currentPlan.status==="running"&&<button onClick={taskPause}>Pause</button>}{currentPlan&&currentPlan.status==="paused"&&<button onClick={taskResume}>Resume</button>}{currentPlan&&(currentPlan.status==="running"||currentPlan.status==="paused")&&<button onClick={taskCancel}>Cancel</button>}</div></div><div className="tasks-body" style={{overflowY:"auto",maxHeight:"60vh"}}>{currentPlan?(<><div className="tasks-progress"><div className="tasks-progress-bar"><div className="tasks-progress-fill" style={{width:(currentPlan.tasks.length?Math.round(100*currentPlan.tasks.filter(t=>t.state==="succeeded").length/currentPlan.tasks.length):0)+"%"}}></div></div><span>{currentPlan.tasks.filter(t=>t.state==="succeeded").length}/{currentPlan.tasks.length}</span></div>{currentPlan.tasks.map(t=>{const mark={succeeded:"âœ“",failed:"âœ—",running:"â–¶",pending:"â—‹",blocked:"âŠ˜",cancelled:"âœ•"}[t.state];return <div key={t.id} className={"task-item task-"+t.state} onClick={()=>setTaskPanelExpanded(taskPanelExpanded===t.id?null:t.id)} style={{borderBottom:"1px solid #334155",padding:"8px 0",cursor:"pointer"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><span className="task-mark">{mark}</span><strong>{t.id}</strong> <span className="task-title">{t.title}</span> <span className="task-agent">({t.agent})</span>{t.dependencies.length&&<span className="task-deps">deps:{t.dependencies.join(",")}</span>}</div>{taskPanelExpanded===t.id&&<div className="task-details" style={{marginTop:6,fontSize:12,color:"#94a3b8"}}>{t.objective&&<div><strong>Objective:</strong> {t.objective}</div>}{t.expectedResult&&<div><strong>Expected:</strong> {t.expectedResult}</div>}{t.microTasks&&t.microTasks.length&&<div><strong>Steps:</strong> {t.microTasks.join(" â†’ ")}</div>}{t.validation&&t.validation.length&&<div><strong>Validation:</strong> {t.validation.join("; ")}</div>}{t.error&&<div style={{color:"#f87171"}}><strong>Error:</strong> {t.error}</div>}</div>}<div className="task-actions" style={{marginTop:6,display:"flex",gap:6}}>{t.state==="pending"?(<><button onClick={()=>taskEditTitle(currentPlan.id,t.id,window.prompt("New title:",t.title)||t.title)}>Edit</button>{currentPlan.status==="confirmed"&&<button onClick={()=>taskStart()}>Start</button>}</>):t.state==="running"?(<><button onClick={()=>taskPause()}>Pause</button><button onClick={()=>taskCancel()}>Cancel</button></>):t.state==="failed"?(<><button onClick={()=>taskRetry(t.id)}>Retry</button><button onClick={()=>{if(confirmTaskDelete===t.id){void taskDelete(currentPlan.id,t.id);setConfirmTaskDelete(null);}else{setConfirmTaskDelete(t.id);}}}>{confirmTaskDelete===t.id?"Confirm delete?":"Delete"}</button></>):null}</div></div>})}</>):<div className="task-empty"><p>No task plan yet.</p><button onClick={()=>taskNew("New goal","medium")}>Create plan</button></div>}</div></aside>{panel==="Browser"&&<section className="bottom-panel"><strong>Browser</strong><p>Autonomous operation remains blocked until network containment is verified.</p></section>}<div className="panel-toolbar">{["None","Terminal","Browser"].map(p=><button key={p} aria-pressed={panel===p} onClick={()=>setPanel(p)}>{p==="None"?"Hide panel":p}</button>)}<button aria-pressed={assistant} onClick={()=>setAssistant(v=>!v)}>AI panel</button></div></section>{assistant&&<section className="assistant-panel" aria-label="AI assistant"><div className="section-label">AI ASSISTANT</div><h3>Project assistant</h3><label>Provider<select value={chatProviderId} onChange={e=>{setChatProviderId(e.target.value);setInputRate("");setOutputRate("");if(e.target.value==="synthetic")setChatImages([]);}}><option value="synthetic">Synthetic fixture</option><option value="nvidia">NVIDIA compatible</option><option value="openai">OpenAI compatible</option><option value="anthropic">Anthropic Messages</option><option value="gemini">Google Gemini</option><option value="ollama">Ollama (local)</option><option value="lm-studio">LM Studio (local)</option><option value="custom">Custom (BYOK)</option></select></label><label>Model<input value={chatModelId} maxLength={128} onChange={e=>{setChatModelId(e.target.value);setInputRate("");setOutputRate("");}}/></label><label>Input price USD / 1M tokens<input type="number" min="0" max="1000000" step="0.000001" value={inputRate} onChange={e=>setInputRate(e.target.value)}/></label><small>Enter the providerâ€™s current rates; costs remain unpriced when rates are blank.</small><label>Output price USD / 1M tokens<input type="number" min="0" max="1000000" step="0.000001" value={outputRate} onChange={e=>setOutputRate(e.target.value)}/></label>{chatProviderId!=="synthetic"&&<label>Endpoint<input value={chatEndpoint} maxLength={2048} placeholder={chatProviderId==="anthropic"?"https://api.anthropic.com/v1/messages":chatProviderId==="gemini"?"https://generativelanguage.googleapis.com/v1beta":chatProviderId==="ollama"?"http://localhost:11434/v1/chat/completions":chatProviderId==="lm-studio"?"http://localhost:1234/v1/chat/completions":"https://integrate.api.nvidia.com/v1/chat/completions"} onChange={e=>setChatEndpoint(e.target.value)}/></label>}<label>BYOK key (encrypted by OS, bound to the approved endpoint)<input type="password" autoComplete="off" maxLength={4096} value={providerKey} onChange={e=>setProviderKey(e.target.value)}/></label><div><button disabled={(!providerKey.trim()&&chatProviderId!=="ollama"&&chatProviderId!=="lm-studio")||(chatProviderId!=="synthetic"&&!chatEndpoint.trim())} onClick={configureProvider}>Store encrypted key</button><button disabled={!providerConfigured} onClick={async()=>{await window.witflag.deleteProviderKey(chatProviderId);setProviderConfigured(false);setStoredEndpoint("");}}>Delete key</button></div><small>{(chatProviderId==="ollama"||chatProviderId==="lm-studio")?"Local endpoint ready; key optional":providerConfigured?("Encrypted key configured"+(storedEndpoint?" for "+storedEndpoint:"")):"No key stored"}</small><textarea aria-label="AI prompt" maxLength={32768} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={chatProviderId==="synthetic"?"Synthetic chat prompt":"Chat prompt (streams from the approved provider route)"}/><label>Images (PNG/JPEG/WEBP, up to 2 MiB each)<input aria-label="Attach images" type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={streaming||chatProviderId==="synthetic"} onChange={e=>{void attachImages(e.currentTarget.files);e.currentTarget.value="";}}/></label>{chatImages.length>0&&<div aria-label="Image attachments">{chatImages.map((image,index)=><span key={index}>{image.mediaType} Â· {(image.data.length*3/4/1024).toFixed(0)} KiB <button type="button" disabled={streaming} onClick={()=>setChatImages(old=>old.filter((_,i)=>i!==index))}>Remove image {index+1}</button></span>)}</div>}<div>{history.length>0&&<button disabled={streaming} onClick={newConversation}>New conversation</button>}{streaming&&<button onClick={cancelChat}>Cancel</button>}<button disabled={streaming||!prompt.trim()||(chatProviderId!=="synthetic"&&!chatEndpoint.trim())} onClick={sendChat}>{streaming?"Streamingâ€¦":(chatProviderId==="synthetic"?"Send synthetic chat":"Send chat via provider")}</button></div><pre role="status">{chatReply}</pre>{chatReply&&<div className="copy-actions"><button onClick={()=>void copyTextDesktop(chatReply,"last")}>{copiedKey==="last"?"Copied âœ“":"Copy response"}</button>{lastCodeBlock(chatReply)&&<button onClick={()=>void copyTextDesktop(lastCodeBlock(chatReply)!,"code")}>{copiedKey==="code"?"Copied âœ“":"Copy code"}</button>}</div>}{history.filter(m=>m.role==="assistant").map((m,i)=><div key={i} className="copy-actions"><button onClick={()=>void copyTextDesktop(m.content,`hist-${i}`)}>{copiedKey===`hist-${i}`?"Copied âœ“":"Copy response"}</button></div>)}<small>{tokenNote}</small>{continuityNote&&<div role="status" aria-label="SMCE continuity">{continuityNote}</div>}<small>Each provider route requires explicit approval and each key is bound to its approved destination. Recorded usage is observational, not a billing guarantee.</small></section>}</section><footer>{error||"Read-only preview Â· runtime verification pending"}</footer></main>;
}
