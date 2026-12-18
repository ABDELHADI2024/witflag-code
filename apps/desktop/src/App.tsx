import React,{useEffect,useRef,useState} from "react";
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
import {AgentManager} from "./components/agents/AgentManager";
import {TaskPanel} from "./components/tasks/TaskPanel";
import {TaskMonitor} from "./components/tasks/TaskMonitor";
import {ChatPanel} from "./components/chat/ChatPanel";
import {useTaskPlan} from "./hooks/useTaskPlan";
import {useAgents} from "./hooks/useAgents";
import {useChat} from "./hooks/useChat";
(self as any).MonacoEnvironment={getWorker:()=>new EditorWorker()};
export function App(){
 const [workspace,setWorkspace]=useState("No workspace"),[files,setFiles]=useState<string[]>([]),[file,setFile]=useState(""),[content,setContent]=useState(""),[error,setError]=useState(""),[view,setView]=useState("Editor"),[busy,setBusy]=useState(false);
 const [draftOpen,setDraftOpen]=useState(false);
 const [gitOutput,setGitOutput]=useState("");
 const busRef=useRef(new EventBus());
 const notifyRef=useRef(new NotificationCenter());
 const [notifications,setNotifications]=useState<Notification[]>([]);
 const notify=(level:Notification["level"],message:string)=>{busRef.current.emit({type:"notify",level,message});notifyRef.current.push(level,message);};
 // Mission 08 (M08-A01): task plan, agent registry and chat logic live in
 // dedicated hooks (moved verbatim). App keeps composition, navigation and
 // workspace/editor concerns. Behaviour is unchanged; all Mission 07 E2E
 // selectors (classes, aria-labels) are preserved in the extracted components.
 const chat=useChat(setError);
 const taskPlan=useTaskPlan(notify,{providerId:chat.chatProviderId,modelId:chat.chatModelId,endpoint:chat.chatEndpoint});
 const agentsModel=useAgents(notify);
 const [tabs,setTabs]=useState<string[]>([]),[assistant,setAssistant]=useState(true),[panel,setPanel]=useState("None");
 const [query,setQuery]=useState(""),[results,setResults]=useState<{path:string;line:number}[]>([]),[searchNote,setSearchNote]=useState("");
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
 async function search(){setBusy(true);setResults([]);setSearchNote("");try{const r=await window.witflag.search(query);setResults(r.matches);setSearchNote(`${r.matches.length} matches · ${r.skipped} skipped${r.truncated?" · truncated":""}`);}catch{setSearchNote("Search failed");}finally{setBusy(false);}}
 async function gitQuery(query:"status"|"diff"|"staged"|"log"|"branches"){setBusy(true);setError("");try{const r=await window.witflag.gitQuery(query);setGitOutput(r.output||"(no output)");}catch{setError("Git query failed.");setGitOutput("");}finally{setBusy(false);}}
 const host=useRef<HTMLDivElement>(null),editor=useRef<monaco.editor.IStandaloneCodeEditor|null>(null);
 useEffect(()=>{if(!host.current)return;const e=monaco.editor.create(host.current,{value:"",language:"plaintext",theme:"vs-dark",automaticLayout:true,readOnly:true});editor.current=e;return()=>{e.dispose();editor.current=null;};},[]);
 useEffect(()=>{editor.current?.setValue(content);},[content]);
 async function open(){if(draftOpen)return;setBusy(true);setError("");try{const name=await window.witflag.openWorkspace();if(name){setWorkspace(name);setResults([]);setSearchNote("");setFile("");setContent("");setTabs([]);setFiles([]);chat.resetForWorkspace();setFiles(await window.witflag.listFiles());const saved=await window.witflag.conversationLoad();if(saved)chat.restoreConversation(saved);await chat.loadUsageNote();chat.refreshKeyStatus();}}catch{setError("Workspace could not be opened.");}finally{setBusy(false);}}
 async function read(name:string){if(draftOpen)return;setBusy(true);setError("");try{const text=await window.witflag.readFile(name);setFile(name);setTabs(old=>old.includes(name)?old:[...old.slice(-11),name]);setContent(text);setView("Editor");}catch{setError("File could not be read.");}finally{setBusy(false);}}
   return <main><header><strong>WITFLAG CODE</strong><nav>{["Editor","Search","Agent Studio","Mission Control","Memory Center","Extensions","Browser","Settings","Tasks","Agents"].map(v=><button key={v} disabled={draftOpen} onClick={()=>setView(v)} aria-pressed={view===v}>{v}</button>)}</nav><button disabled={busy||draftOpen} onClick={open}>Open workspace</button></header>{notifications.length>0&&<div className="notifications" role="status" aria-live="polite">{notifications.map(n=><div key={n.id} className={`notification notification-${n.level}`}><span>{n.message}</span><button aria-label="Dismiss notification" onClick={()=>notifyRef.current.dismiss(n.id)}>×</button></div>)}</div>}<section className="body"><div className="activity" aria-label="Activity shortcuts">{["Editor","Search","Agent Studio","Mission Control","Memory Center","Extensions","Browser","Settings"].map((v,i)=><button key={v} title={v} aria-label={v+" shortcut"} aria-pressed={view===v} disabled={draftOpen} onClick={()=>setView(v)}>{["▤","⌕","AI","▦","M","◇","◎","⚙"][i]}</button>)}</div><aside><div className="section-label">EXPLORER</div><h3>{workspace}</h3>{files.map(f=><button disabled={busy||draftOpen} key={f} onClick={()=>read(f)}>{f}</button>)}</aside><section className="center"><div className="tab">{view==="Editor"?(file||"Select a file"):view}</div>{view==="Settings"&&<div className="settings" aria-label="Settings"><h3>Settings</h3><label>Theme <select aria-label="Theme" value={settings.theme} onChange={e=>setSettings(s=>({...s,theme:e.target.value as AppSettings["theme"]}))}><option value="dark">Dark</option><option value="light">Light</option></select></label><label>Font size <input aria-label="Font size" type="number" min={10} max={24} value={settings.fontSize} onChange={e=>setSettings(s=>({...s,fontSize:Number(e.target.value)}))}/></label><label>Tab size <input aria-label="Tab size" type="number" min={1} max={8} value={settings.tabSize} onChange={e=>setSettings(s=>({...s,tabSize:Number(e.target.value)}))}/></label><label>Word wrap <input aria-label="Word wrap" type="checkbox" checked={settings.wordWrap} onChange={e=>setSettings(s=>({...s,wordWrap:e.target.checked}))}/></label><label>Minimap <input aria-label="Minimap" type="checkbox" checked={settings.minimap} onChange={e=>setSettings(s=>({...s,minimap:e.target.checked}))}/></label><h4>Accessibility</h4><label>High contrast <input aria-label="High contrast" type="checkbox" checked={settings.accessibility.highContrast} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,highContrast:e.target.checked}}))}/></label><label>Reduced motion <input aria-label="Reduced motion" type="checkbox" checked={settings.accessibility.reducedMotion} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,reducedMotion:e.target.checked}}))}/></label><label>Font scale <input aria-label="Font scale" type="number" min={0.8} max={2} step={0.1} value={settings.accessibility.fontScale} onChange={e=>setSettings(s=>({...s,accessibility:{...s.accessibility,fontScale:Number(e.target.value)}}))}/></label><h4>Shortcuts</h4><ul>{defaultShortcuts.map(s=><li key={s.action}><kbd>{(s.ctrl?"Ctrl+":"")+(s.shift?"Shift+":"")+(s.alt?"Alt+":"")+s.key}</kbd> — {s.description}</li>)}</ul></div>}{view==="Editor"&&tabs.length>0&&<div className="file-tabs" aria-label="Open files">{tabs.map(t=><button key={t} disabled={busy||draftOpen} aria-pressed={file===t} onClick={()=>read(t)}>{t}</button>)}</div>}{view==="Editor"&&file&&!draftOpen&&<button disabled={busy} onClick={()=>setDraftOpen(true)}>Edit local draft</button>}<div ref={host} className="editor" style={{display:view==="Editor"&&!draftOpen?"block":"none"}}/>{draftOpen&&<EditDraft name={file} original={content} onClose={()=>setDraftOpen(false)} onSave={async replacement=>{await window.witflag.saveDraft(file,replacement);setContent(replacement);}}/>}{view==="Extensions"&&<ExtensionManager/>}{view==="Search"&&<div><input aria-label="Search query" value={query} onChange={e=>setQuery(e.target.value)}/><button disabled={busy||!query.trim()} onClick={search}>Search</button><p>{searchNote}</p>{results.map(r=><button disabled={busy||draftOpen} key={r.path+":"+r.line} onClick={()=>read(r.path)}>{r.path}:{r.line}</button>)}</div>}{view==="Mission Control"&&<MissionControl workspace={workspace}/>}{view==="Agent Studio"&&<AgentStudio workspace={workspace}/>} <span>{/* workspace scoped */}</span> {view==="Memory Center"&&<MemoryCenter key={workspace}/>} {view==="Browser"&&<BrowserPreview key={workspace}/>}
{view==="Agents"&&<AgentManager agents={agentsModel.agents} loading={agentsModel.loading} error={agentsModel.error} onCreate={agentsModel.agentCreate} onConfigure={agentsModel.agentConfigure} onDelete={agentsModel.agentDelete} onDuplicate={agentsModel.agentDuplicate} onEnable={agentsModel.agentEnable} onDisable={agentsModel.agentDisable} loadModels={agentsModel.loadProviderModels}/>} {view==="Tasks"&&<TaskPanel currentPlan={taskPlan.currentPlan} onNew={taskPlan.taskNew} onAdd={taskPlan.taskAdd} onConfirm={taskPlan.taskConfirm} onStart={taskPlan.taskStart} onPause={taskPlan.taskPause} onResume={taskPlan.taskResume} onCancel={taskPlan.taskCancel} onRetry={taskPlan.taskRetry} onEditTitle={(taskId,title)=>{if(taskPlan.currentPlan)void taskPlan.taskEditTitle(taskPlan.currentPlan.id,taskId,title);}} onDelete={(taskId)=>{if(taskPlan.currentPlan)void taskPlan.taskDelete(taskPlan.currentPlan.id,taskId);}} onSave={()=>{if(taskPlan.currentPlan)void taskPlan.taskSave(taskPlan.currentPlan.id);}} onLoadLatest={taskPlan.taskLoadLatest} onReorder={(from,to)=>{if(taskPlan.currentPlan)void taskPlan.taskReorder(taskPlan.currentPlan.id,from,to);}} onSuggest={taskPlan.taskSuggest} onApplyProposal={taskPlan.taskApplyProposal}/>}{panel==="Terminal"&&<section className="bottom-panel"><strong>Git and terminal controls</strong><div className="git-controls">{(["status","diff","staged","log","branches"] as const).map(query=><button key={query} disabled={busy||workspace==="No workspace"} onClick={()=>gitQuery(query)}>{query}</button>)}</div><pre aria-label="Git output">{gitOutput||"Select a read-only Git query."}</pre></section>}{panel==="Browser"&&<section className="bottom-panel"><strong>Browser</strong><p>Autonomous operation remains blocked until network containment is verified.</p></section>}<div className="panel-toolbar">{["None","Terminal","Browser"].map(p=><button key={p} aria-pressed={panel===p} onClick={()=>setPanel(p)}>{p==="None"?"Hide panel":p}</button>)}<button aria-pressed={assistant} onClick={()=>setAssistant(v=>!v)}>AI panel</button></div></section><TaskMonitor plan={taskPlan}/>{assistant&&<ChatPanel chat={chat}/>}</section><footer>{error||"Read-only preview · runtime verification pending"}</footer></main>;
}
