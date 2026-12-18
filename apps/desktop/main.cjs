const {app,BrowserWindow,ipcMain,dialog,session,safeStorage}=require("electron");
const {autoUpdater}=require("electron-updater");
const path=require("node:path");
const fs=require("node:fs/promises");
const {randomUUID}=require("node:crypto");
const {pathToFileURL}=require("node:url");
const entry=path.join(__dirname,"dist","index.html");
let win,workspace,opening=false;
let browserSession=null;
const browserSessions=new Map();
// Task and agent logic lives in task-store.cjs / agent-store.cjs: pure
// modules shared with the test suite. The main process owns IPC, the
// workspace execution and persistence only.
const {TaskPlanRegistry,planProgress,readyTasks,buildSuggestPrompt,parseProposal}=require("./task-store.cjs");
const {AgentRegistry}=require("./agent-store.cjs");
const taskEventListeners=new Set();
// Every registry mutation emits an event; persistence rides on the same seam
// so a plan survives restarts without the handlers knowing about the file.
function emitTaskEvent(data){for(const cb of taskEventListeners)cb(data);persistTaskPlans();}
const taskRegistry=new TaskPlanRegistry({emit:emitTaskEvent});
const runningPlans=new Set();
const taskPlansPath=path.join(app.getPath("userData"),"witflag-task-plans.json");
const MAX_PERSISTED_TASK_PLANS=128;
let taskPersistQueue=Promise.resolve();
async function writeTaskStore(plans){if(plans.length>MAX_PERSISTED_TASK_PLANS)throw Error("Task store capacity exceeded");const temp=taskPlansPath+".tmp-"+randomUUID();await fs.writeFile(temp,JSON.stringify(plans,null,2),{encoding:"utf8",mode:0o600,flag:"wx"});await fs.chmod(temp,0o600);await fs.rename(temp,taskPlansPath).catch(async e=>{await fs.unlink(temp).catch(()=>{});throw e;});}
function persistTaskPlans(){const plans=Array.from(taskRegistry.plans.values());taskPersistQueue=taskPersistQueue.then(()=>writeTaskStore(plans)).catch(err=>{console.error("Task persistence failed:",err&&err.message?err.message:err);});return taskPersistQueue;}
// Hydration: a corrupted store starts empty; plans left "running" by a crash
// come back as "paused" because the executor cannot resume their state.
async function initTaskRegistry(){try{const stat=await fs.lstat(taskPlansPath);if(stat.isSymbolicLink()||!stat.isFile()||stat.size>4194304||stat.nlink!==1)return 0;const data=JSON.parse(await fs.readFile(taskPlansPath,"utf8"));if(!Array.isArray(data))return 0;let loaded=0;for(const p of data){try{if(!p||typeof p.id!=="string"||typeof p.goal!=="string"||!Array.isArray(p.tasks))continue;if(p.status==="running")p.status="paused";taskRegistry.plans.set(p.id,p);loaded++;}catch{ }}return loaded;}catch(e){if(e&&e.code!=="ENOENT")console.error("Task store could not be read; starting empty:",e&&e.message?e.message:e);return 0;}}
// Agent registry (Lot 08/10). Identity, configuration, lifecycle and
// validation are delegated to AgentRegistry; profiles come from the common
// engine catalog bundled as agent-catalog.cjs (never duplicated here).
const agentEventListeners=new Set();
function emitAgentEvent(data){for(const cb of agentEventListeners)cb(data);}
let agentRegistry=null;
const agentsPath=path.join(app.getPath("userData"),"witflag-agents.json");
const MAX_PERSISTED_AGENTS=512;
let agentPersistQueue=Promise.resolve();
const withAgentStore=(task)=>{const run=agentPersistQueue.catch(()=>{}).then(task);agentPersistQueue=run.catch(()=>{});return run;};
// The agent store follows the vault hardening pattern: no symlinks, regular
// file only, size and link-count checks, atomic rename, 0600 permissions.
async function readAgentStore(){let stat;try{stat=await fs.lstat(agentsPath);}catch(e){if(e.code==="ENOENT")return[];throw e;}if(stat.isSymbolicLink()||!stat.isFile()||stat.size>2097152||stat.nlink!==1)throw Error("Invalid agent store");const handle=await fs.open(agentsPath,"r");try{const opened=await handle.stat();if(!opened.isFile()||opened.size>2097152||opened.nlink!==1||opened.dev!==stat.dev||opened.ino!==stat.ino)throw Error("Invalid agent store");const data=JSON.parse(await handle.readFile("utf8"));if(!Array.isArray(data)||data.length>MAX_PERSISTED_AGENTS)throw Error("Invalid agent store");return data;}finally{await handle.close();}}
async function writeAgentStore(entries){if(entries.length>MAX_PERSISTED_AGENTS)throw Error("Agent store capacity exceeded");const temp=agentsPath+".tmp-"+randomUUID();await fs.writeFile(temp,JSON.stringify(entries,null,2),{encoding:"utf8",mode:0o600,flag:"wx"});await fs.chmod(temp,0o600);await fs.rename(temp,agentsPath).catch(async e=>{await fs.unlink(temp).catch(()=>{});throw e;});}
function persistAgentStore(){return withAgentStore(async()=>{await writeAgentStore(agentRegistry.snapshot());});}
async function initAgentRegistry(){const {profiles}=require("./agent-catalog.cjs");agentRegistry=new AgentRegistry({profiles,emit:emitAgentEvent,onChange:()=>{persistAgentStore().catch(err=>{console.error("Agent persistence failed:",err&&err.message?err.message:err);});}});try{const entries=await readAgentStore();const {loaded,skipped}=agentRegistry.loadAll(entries);if(skipped)console.warn(`Agent store: skipped ${skipped} invalid entr${skipped===1?"y":"ies"}`);return loaded;}catch(err){console.error("Agent store could not be read; starting empty:",err&&err.message?err.message:err);return 0;}}
// Inter-agent message queue (Lot 14). Prevents infinite loops via maxDepth.
const messageQueue=[];
const MAX_MESSAGE_DEPTH=10;
function routeMessage(msg){if(msg.depth>=MAX_MESSAGE_DEPTH)return;messageQueue.push(msg);processMessageQueue();}
function processMessageQueue(){while(messageQueue.length){const msg=messageQueue.shift();const target=agentRegistry?agentRegistry.get(msg.to):null;if(target&&target.onMessage){try{target.onMessage(msg);}catch(e){console.error('Agent message handler error:',e.message);}}emitAgentEvent({type:'agent-message',message:msg});}}
// Bounded parallel task execution (Lot 07/42). Ready tasks run concurrently
// up to MAX_PARALLEL_TASKS; dependencies are honoured by readyTasks; pause and
// cancel stop new scheduling while in-flight tasks are allowed to settle.
const MAX_PARALLEL_TASKS=4;
function taskPrompt(plan,task){return `Overall goal: ${plan.goal}\nYour task (${task.agent}): ${task.title}\n${task.objective?"Objective: "+task.objective:""}\n${task.expectedResult?"Expected result: "+task.expectedResult:""}\nAllowed tools: read,write,terminal\nComplete this task and answer with what you did.`;}
async function runTask(plan,ws,task){const tasksSnapshot=plan.tasks;try{const result=await ws.chat({prompt:taskPrompt(plan,task),providerId:"synthetic",modelId:"default",endpoint:""});if(tasksSnapshot!==plan.tasks)throw Error("Plan mutated");const live=plan.tasks.find(x=>x.id===task.id);if(!live||live.state!=="running")return;taskRegistry.markTask(plan.id,task.id,"succeeded",{result:result.text||"done"});}catch(err){const live=plan.tasks.find(x=>x.id===task.id);if(!live||live.state!=="running")return;taskRegistry.markTask(plan.id,task.id,"failed",{error:String(err&&err.message?err.message:err)});}}
async function runPlan(plan,ws){const inFlight=new Map();try{while(true){if(plan.status==="running"){for(const task of readyTasks(plan.tasks)){if(inFlight.size>=MAX_PARALLEL_TASKS)break;if(plan.status!=="running")break;taskRegistry.markTaskStarted(plan.id,task.id);inFlight.set(task.id,runTask(plan,ws,task).finally(()=>{inFlight.delete(task.id);}));}}if(inFlight.size===0)break;await Promise.race([...inFlight.values()]);}if(plan.status==="running"){const settled=plan.tasks.every(t=>["succeeded","failed","blocked","cancelled"].includes(t.state));taskRegistry.finish(plan.id,settled?"done":"paused");}}catch(err){taskRegistry.finish(plan.id,"failed",{error:String(err&&err.message?err.message:err)});}}
function beginPlanExecution(plan){if(runningPlans.has(plan.id))return;const ws=workspace;if(!ws)return;runningPlans.add(plan.id);runPlan(plan,ws).finally(()=>{runningPlans.delete(plan.id);});}
const vaultPath=path.join(app.getPath("userData"),"witflag-provider-vault.json");
let vaultQueue=Promise.resolve();
const withVault=(task)=>{const run=vaultQueue.catch(()=>{}).then(task);vaultQueue=run.catch(()=>{});return run;};
async function readVault(){let pathStat;try{pathStat=await fs.lstat(vaultPath);}catch(e){if(e.code==="ENOENT")return {};throw e}if(pathStat.isSymbolicLink()||!pathStat.isFile()||pathStat.size>1048576||pathStat.nlink!==1)throw Error("Invalid vault");const handle=await fs.open(vaultPath,"r");try{const openedStat=await handle.stat();if(!openedStat.isFile()||openedStat.size>1048576||openedStat.nlink!==1||openedStat.dev!==pathStat.dev||openedStat.ino!==pathStat.ino)throw Error("Invalid vault");const vault=JSON.parse(await handle.readFile("utf8"));if(!vault||typeof vault!=="object"||Array.isArray(vault))throw Error("Invalid vault");return vault;}finally{await handle.close();}}
async function writeVault(vault){const temp=vaultPath+".tmp-"+randomUUID();if(Object.keys(vault).length>32)throw Error("Vault capacity exceeded");await fs.writeFile(temp,JSON.stringify(vault,null,2),{encoding:"utf8",mode:0o600,flag:"wx"});await fs.chmod(temp,0o600);await fs.rename(temp,vaultPath).catch(async e=>{await fs.unlink(temp).catch(()=>{});throw e});}
function trusted(event){if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==pathToFileURL(entry).href)throw Error("Unauthorized IPC");}
const providerIdOk=(v)=>typeof v==="string"&&/^[a-z][a-z0-9-]{0,63}$/.test(v);
const isLocalHttp=(url)=>url.protocol==="http:"&&["localhost","localhost.","127.0.0.1","[::1]"].includes(url.hostname);
const endpointOrigin=(endpoint)=>{const url=new URL(endpoint);if((url.protocol!=="https:"&&!isLocalHttp(url))||url.username||url.password||url.search||url.hash)throw Error("Invalid provider endpoint");return url.origin;};
const validProviderEndpoint=(endpoint)=>{try{const url=new URL(endpoint);return (url.protocol==="https:"||isLocalHttp(url))&&!url.username&&!url.password&&!url.search&&!url.hash;}catch{return false;}};
app.whenReady().then(async()=>{
  // Restore persisted agents and task plans before any handler can serve
  // them; a corrupted store starts empty instead of bricking the app.
  await initAgentRegistry();
  await initTaskRegistry();
  session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  session.defaultSession.webRequest.onHeadersReceived((details,callback)=>{
    callback({responseHeaders:Object.assign({},details.responseHeaders,{"Content-Security-Policy":["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'"]})});
  });
  win=new BrowserWindow({width:1280,height:800,webPreferences:{preload:path.join(__dirname,"preload.cjs"),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
  win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  win.webContents.on("will-navigate",e=>e.preventDefault());
  autoUpdater.autoDownload=false;
  autoUpdater.on("update-available",()=>{win.webContents.send("update:available");});
  autoUpdater.on("update-downloaded",()=>{win.webContents.send("update:downloaded");});
  autoUpdater.on("error",err=>{console.error("Auto-updater error:",err);});
  autoUpdater.checkForUpdates();
  ipcMain.handle("workspace:open",async e=>{trusted(e);if(opening)throw Error("Workspace selection busy");opening=true;try{const result=await dialog.showOpenDialog(win,{properties:["openDirectory"]});if(result.canceled)return null;const root=await fs.realpath(result.filePaths[0]);const next=await require("./workspace-host.cjs").createWorkspace(root,async proposal=>{const approval=await dialog.showMessageBox(win,{type:"warning",title:"Approve disk write",message:`Save changes to ${proposal.path}?`,detail:"The file will be replaced only if it is unchanged since it was read.",buttons:["Cancel","Approve save"],defaultId:0,cancelId:0,noLink:true});return approval.response===1;},{dataDir:path.join(app.getPath("userData"),"workspace-data"),
  // CTO: explicit route approval. A provider route (provider + destination
  // origin) is approved once through a blocking dialog and then persisted in
  // the vault record, so the approval is auditable and verifiable. Reuse of an
  // already approved identical route does not prompt again; any other
  // destination requires a fresh explicit approval.
  approveRoute:async(providerId,endpoint)=>{try{const vault=await withVault(()=>readVault());const record=vault[providerId];if(record&&record.endpoint===endpoint)return true;}catch{}if(!win)return false;const origin=endpointOrigin(endpoint);const approval=await dialog.showMessageBox(win,{type:"warning",title:"Approve provider route",message:`Allow provider "${providerId}" to send requests to ${origin}?`,detail:"The stored API key will be transmitted only to this approved destination. Any other address will be refused.",buttons:["Cancel","Approve route"],defaultId:0,cancelId:0,noLink:true});return approval.response===1;},
  // CTO: the stored key is bound to its approved destination. A key is
  // decrypted only when the requested endpoint matches the recorded one, so a
  // key can never be transmitted to an arbitrary address.
  getKey:async(providerId,endpoint)=>{const vault=await withVault(()=>readVault());const record=vault[providerId];if(!record?.ciphertext)return undefined;if(record.endpoint!==endpoint)throw Error("Stored key is bound to a different endpoint");return safeStorage.decryptString(Buffer.from(record.ciphertext,"base64"));},
  approveTool:async(tool,args)=>{if(!win)return false;const approval=await dialog.showMessageBox(win,{type:"warning",title:"Approve AI tool call",message:`Allow ${tool.id} for this request?`,detail:`${tool.description}\nArguments: ${JSON.stringify(args).slice(0,2000)}`,buttons:["Cancel","Approve once"],defaultId:0,cancelId:0,noLink:true});return approval.response===1;}});const previous=workspace;const activeStreams=Array.from(chatStreams.values());for(const handle of activeStreams)handle.cancel();await Promise.allSettled(activeStreams.map(handle=>handle.result));workspace=undefined;chatStreams.clear();try{await previous?.close();}catch(error){await next.close().catch(()=>{});throw error;}workspace=next;return path.basename(root);}finally{opening=false;}});
 ipcMain.handle("workspace:list",async e=>{trusted(e);if(!workspace)return [];const current=workspace;const result=await current.list();if(current!==workspace)throw Error("Workspace changed");return result.entries.filter(x=>x.kind==="file").map(x=>x.path);});
 ipcMain.handle("workspace:read",async(e,name)=>{trusted(e);if(!workspace||typeof name!=="string")throw Error("Invalid request");const current=workspace;const result=await current.read(name);if(current!==workspace)throw Error("Workspace changed");return result;});
 ipcMain.handle("workspace:search",async(e,query)=>{trusted(e);if(!workspace||typeof query!=="string")throw Error("Invalid request");const current=workspace;const result=await current.search(query);if(current!==workspace)throw Error("Workspace changed");return result;});
 ipcMain.handle("mission:save-plan",(e,plan)=>{trusted(e);if(!workspace||!plan||typeof plan!=="object")throw Error("Invalid mission plan");return workspace.missionSavePlan(plan);});
 ipcMain.handle("mission:load",(e,missionId)=>{trusted(e);if(!workspace||typeof missionId!=="string")throw Error("Invalid mission query");return workspace.missionLoad(missionId);});
 ipcMain.handle("mission:load-latest",e=>{trusted(e);if(!workspace)throw Error("No workspace");return workspace.missionLoadLatest();});
 ipcMain.handle("conversation:load",e=>{trusted(e);if(!workspace)throw Error("No workspace");return workspace.conversationLoad();});
 ipcMain.handle("conversation:save",async(e,messages,providerId,modelId)=>{trusted(e);if(!workspace||!Array.isArray(messages)||typeof providerId!=="string"||typeof modelId!=="string")throw Error("Invalid conversation");return workspace.conversationSave(messages,{providerId,modelId});});
 ipcMain.handle("workspace:save",async(e,name,replacement)=>{trusted(e);if(!workspace||typeof name!=="string"||typeof replacement!=="string")throw Error("Invalid save request");const current=workspace;const result=await current.save(name,replacement);if(current!==workspace)throw Error("Workspace changed");return result;});
 ipcMain.handle("workspace:git",async(e,query)=>{trusted(e);if(!workspace||typeof query!=="string")throw Error("Invalid Git query");const current=workspace;const result=await current.git(query);if(current!==workspace)throw Error("Workspace changed");return result;});
 // CTO: storing a key now requires the approved destination it is bound to.
 ipcMain.handle("provider:key:set",async(e,providerId,key,endpoint)=>{trusted(e);if(!providerIdOk(providerId)||typeof key!=="string"||!key.trim()||key.length>4096||/[\r\n]/.test(key))throw Error("Invalid provider credential");if(typeof endpoint!=="string")throw Error("Provider endpoint required");const origin=endpointOrigin(endpoint);const approval=await dialog.showMessageBox(win,{type:"warning",title:"Approve credential destination",message:`Store a key for ${providerId} at ${origin}?`,buttons:["Cancel","Approve"],defaultId:0,cancelId:0,noLink:true});if(approval.response!==1)throw Error("Credential destination denied");if(!safeStorage.isEncryptionAvailable())throw Error("OS credential encryption unavailable");return withVault(async()=>{const vault=await readVault();vault[providerId]={ciphertext:safeStorage.encryptString(key).toString("base64"),endpoint:origin,updatedAt:new Date().toISOString()};await writeVault(vault);return {configured:true,endpoint:origin};});});
 ipcMain.handle("provider:key:status",async(e,providerId)=>{trusted(e);if(!providerIdOk(providerId))throw Error("Invalid provider");return withVault(async()=>{const vault=await readVault();const record=vault[providerId];return {configured:typeof record?.ciphertext==="string",endpoint:typeof record?.endpoint==="string"?record.endpoint:undefined};});});
 ipcMain.handle("provider:key:delete",async(e,providerId)=>{trusted(e);if(!providerIdOk(providerId))throw Error("Invalid provider");return withVault(async()=>{const vault=await readVault();delete vault[providerId];await writeVault(vault);return {configured:false};});});
 ipcMain.handle("provider:budget",async(e,providerId)=>{trusted(e);if(!workspace)return undefined;const current=workspace;const result=await current.budgetRemaining(providerId);if(current!==workspace)throw Error("Workspace changed");return result;});
 ipcMain.handle("provider:usage:get",async e=>{trusted(e);if(!workspace)return undefined;const current=workspace;const result=current.usageSummary();if(current!==workspace)throw Error("Workspace changed");return result;});
 ipcMain.handle("provider:chat",async(e,payload)=>{trusted(e);if(!workspace)throw Error("No workspace");const current=workspace;if(typeof payload==="string"){if(!payload.trim()||payload.length>32768)throw Error("Invalid prompt");const result=await current.syntheticChat(payload);if(current!==workspace)throw Error("Workspace changed");return result;}
if(!payload||typeof payload!=="object")throw Error("Invalid chat request");
const {prompt,providerId,modelId,endpoint}=payload;
if(typeof prompt!=="string"||!prompt.trim()||prompt.length>32768)throw Error("Invalid prompt");
if(typeof providerId!=="string"||typeof modelId!=="string")throw Error("Invalid provider route");
if(providerId!=="synthetic"&&(typeof endpoint!=="string"||!validProviderEndpoint(endpoint)))throw Error("Invalid provider endpoint");
const result=await current.chat({prompt,providerId,modelId,endpoint,pricing:payload.pricing});
if(current!==workspace)throw Error("Workspace changed");return result;});
 // CTO LOT 2: progressive streaming with real cancellation. Each chat gets an
 // id; events are forwarded to the trusted renderer only, and a cancel call
 // aborts the in-flight request and its underlying provider stream.
 const chatStreams=new Map();
 ipcMain.handle("provider:chat:start",async(e,payload)=>{trusted(e);if(opening)throw Error("Workspace transition in progress");if(!workspace)throw Error("No workspace");if(!payload||typeof payload!=="object")throw Error("Invalid chat request");const {providerId,modelId,endpoint}=payload;
if(typeof providerId!=="string"||typeof modelId!=="string")throw Error("Invalid provider route");
if(providerId!=="synthetic"&&(typeof endpoint!=="string"||!validProviderEndpoint(endpoint)))throw Error("Invalid provider endpoint");
if(payload.pricing!==undefined&&(!payload.pricing||!Number.isSafeInteger(payload.pricing.inputMicrosPerMillion)||payload.pricing.inputMicrosPerMillion<0||payload.pricing.inputMicrosPerMillion>1000000000000||!Number.isSafeInteger(payload.pricing.outputMicrosPerMillion)||payload.pricing.outputMicrosPerMillion<0||payload.pricing.outputMicrosPerMillion>1000000000000))throw Error("Invalid model pricing");
const current=workspace;const chatId=payload.chatId;
if(typeof chatId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(chatId)||chatStreams.has(chatId))throw Error("Invalid or duplicate chat id");
const sender=e.sender;
const handle=current.chatStream(payload,event=>{if(current===workspace&&!sender.isDestroyed())sender.send("provider:chat:event",{chatId,event});});
chatStreams.set(chatId,handle);
handle.result.catch(()=>{}).finally(()=>{if(chatStreams.get(chatId)===handle)chatStreams.delete(chatId);});
return {chatId};});
 ipcMain.handle("provider:chat:cancel",async(e,chatId)=>{trusted(e);if(typeof chatId!=="string")throw Error("Invalid chat id");const handle=chatStreams.get(chatId);if(handle)handle.cancel();return {cancelled:!!handle};});
 ipcMain.handle("provider:catalog",async e=>{trusted(e);if(!workspace)throw Error("No workspace");const current=workspace;const result=await current.providerCatalog();if(current!==workspace)throw Error("Workspace changed");return result;});
 ipcMain.handle("memory:append",async(e,input)=>{trusted(e);if(!workspace||!input||typeof input!=="object")throw Error("Invalid memory");return workspace.memoryAppend(input)});
 ipcMain.handle("memory:list",async(e,revision,limit)=>{trusted(e);if(!workspace||typeof revision!=="string"||!Number.isSafeInteger(limit))throw Error("Invalid memory query");return workspace.memoryList(revision,limit)});
 ipcMain.handle("continuity:save",async(e,input)=>{trusted(e);if(!workspace||!input||typeof input!=="object")throw Error("Invalid continuity");return workspace.continuitySave(input)});
 ipcMain.handle("continuity:load",async(e,missionId)=>{trusted(e);if(!workspace||typeof missionId!=="string")throw Error("Invalid continuity query");return workspace.continuityLoad(missionId)});
  ipcMain.handle("extensions:catalog",e=>{trusted(e);return require("./extension-catalog.cjs");});
  async function getBrowserSession(){if(typeof globalThis.__witflagBrowserSession==="undefined"){const mod=await import("../../packages/browser/src/index.ts");globalThis.__witflagBrowserSession=mod.BrowserSession;}return globalThis.__witflagBrowserSession;}
  async function getPolicy(){return {capabilities:["browser.navigate","network.request","browser.interact"],allowedOrigins:["http://127.0.0.1:8080","https://example.test","data:"]};}
  async function resolveSession(e,sessionId){trusted(e);if(!sessionId||typeof sessionId!=="string")throw Error("Invalid browser session");const sess=browserSessions.get(sessionId);if(!sess)throw Error("Browser session not found");return sess;}
  ipcMain.handle("browser:launch",async(e,sessionId)=>{trusted(e);const BrowserSession=await getBrowserSession();const policy=await getPolicy();const authorize=async()=>true;const sess=await BrowserSession.open(policy,authorize);browserSessions.set(sessionId,{session:sess,policy});return {sessionId,ok:true};});
  ipcMain.handle("browser:act",async(e,sessionId,action,actor)=>{trusted(e);const sess=await resolveSession(e,sessionId);if(!["human","agent"].includes(actor))throw Error("Invalid actor");await sess.session.act(action,actor);return {ok:true};});
  ipcMain.handle("browser:screenshot",async(e,sessionId)=>{trusted(e);const sess=await resolveSession(e,sessionId);const img=await sess.session.screenshot();return Buffer.from(img).toString("base64");});
  ipcMain.handle("browser:text",async(e,sessionId)=>{trusted(e);const sess=await resolveSession(e,sessionId);return {text:sess.session.text(),errors:sess.session.errorSummary()};});
  ipcMain.handle("browser:close",async(e,sessionId)=>{trusted(e);const sess=await resolveSession(e,sessionId);await sess.session.close();browserSessions.delete(sessionId);return {ok:true};});
  ipcMain.handle("browser:pause",async(e,sessionId)=>{const sess=await resolveSession(e,sessionId);await sess.session.pause();return {ok:true};});
  ipcMain.handle("browser:resume",async(e,sessionId)=>{const sess=await resolveSession(e,sessionId);await sess.session.resume();return {ok:true};});
  ipcMain.handle("browser:mode",async(e,sessionId,mode)=>{trusted(e);const sess=await resolveSession(e,sessionId);sess.session.setMode(mode);return {ok:true};});
  ipcMain.handle("browser:newTab",async(e,sessionId,url)=>{trusted(e);const sess=await resolveSession(e,sessionId);const tabId=await sess.session.newTab(url||"about:blank");return {tabId,ok:true};});
  ipcMain.handle("browser:closeTab",async(e,sessionId,tabId)=>{trusted(e);const sess=await resolveSession(e,sessionId);await sess.session.closeTab(tabId);return {ok:true};});
  ipcMain.handle("browser:switchTab",async(e,sessionId,tabId)=>{trusted(e);const sess=await resolveSession(e,sessionId);await sess.session.switchTab(tabId);return {ok:true};});
  ipcMain.handle("browser:tabs",async(e,sessionId)=>{trusted(e);const sess=await resolveSession(e,sessionId);return {tabs:sess.session.getTabs(),ok:true};});
  ipcMain.handle("browser:activeTab",async(e,sessionId)=>{trusted(e);const sess=await resolveSession(e,sessionId);return {tab:sess.session.getActiveTab(),ok:true};});
  ipcMain.handle("update:install",async()=>{await autoUpdater.quitAndInstall();return {ok:true};});
  ipcMain.handle("update:dismiss",()=>{return {ok:true};});
  // ---- Task Agent IPC (Lot 07/42) - state owned by TaskPlanRegistry ----
  ipcMain.handle("task:plan-create",async(e,plan)=>{trusted(e);if(!workspace)throw Error("No workspace");const p=taskRegistry.createPlan(plan);return {id:p.id,plan:p};});
  ipcMain.handle("task:plan-load",async(e,planId)=>{trusted(e);const p=taskRegistry.get(planId);if(!p)throw Error("Plan not found");return {id:p.id,plan:p};});
  ipcMain.handle("task:plan-load-latest",async e=>{trusted(e);let latest=null;for(const [id,p]of taskRegistry.plans){if(!latest||p.createdAt>latest.createdAt)latest={id,...p};}if(!latest)throw Error("No plan");return {id:latest.id,plan:latest};});
  ipcMain.handle("task:plan-confirm",async(e,planId)=>{trusted(e);const p=taskRegistry.confirm(planId);return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-start",async(e,planId)=>{trusted(e);if(!workspace)throw Error("No workspace");const p=taskRegistry.start(planId);beginPlanExecution(p);return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-pause",async(e,planId)=>{trusted(e);const p=taskRegistry.pause(planId);return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-resume",async(e,planId)=>{trusted(e);if(!workspace)throw Error("No workspace");const p=taskRegistry.resume(planId);if(p.status==="running")beginPlanExecution(p);return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-cancel",async(e,planId)=>{trusted(e);const p=taskRegistry.cancel(planId);return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-retry",async(e,planId,taskId)=>{trusted(e);const p=taskRegistry.retry(planId,taskId);return {id:p.id,progress:planProgress(p.tasks)};});
  // ---- Extended Task Agent IPC ----
  ipcMain.handle("task:plan-edit",async(e,planId,taskId,patch)=>{trusted(e);const p=taskRegistry.editTask(planId,taskId,patch);return {id:p.id,progress:planProgress(p.tasks)};});
  ipcMain.handle("task:plan-delete",async(e,planId,taskId)=>{trusted(e);const p=taskRegistry.deleteTask(planId,taskId);return {id:p.id,progress:planProgress(p.tasks)};});
  ipcMain.handle("task:plan-reorder",async(e,planId,fromIndex,toIndex)=>{trusted(e);const p=taskRegistry.reorder(planId,fromIndex,toIndex);return {id:p.id,progress:planProgress(p.tasks)};});
  ipcMain.handle("task:plan-regenerate",async(e,planId,newTasks)=>{trusted(e);const p=taskRegistry.regenerate(planId,newTasks);return {id:p.id,progress:planProgress(p.tasks)};});
  // Task plans persist in the Desktop task store (userData JSON), not in the
  // workspace mission store: the Task Plan shape is a Task Agent concept and
  // does not satisfy the Mission Plan contract (validatePlan).
  ipcMain.handle("task:plan-save",async(e,planId)=>{trusted(e);const p=taskRegistry.get(planId);if(!p)throw Error("Plan not found");await persistTaskPlans();return {saved:true,id:p.id};});
  // ---- Regeneration with preview (Mission 08, M08-A04) ----
  // suggest: prompt -> provider route (same route as task execution, so the
  // workspace quota/budget machinery applies) -> validated proposal. Nothing
  // is mutated; the renderer must show the preview and ask for confirmation.
  ipcMain.handle("task:plan-suggest",async(e,input)=>{trusted(e);if(!workspace)throw Error("No workspace");const p=taskRegistry.get(input&&input.planId);if(!p)throw Error("Plan not found");const prompt=buildSuggestPrompt(p,input.scope,input.taskId,input.fromIndex,input.toIndex);const result=await workspace.chat({prompt,providerId:"synthetic",modelId:"default",endpoint:""});const tasks=parseProposal(result.text);return {scope:input.scope,taskId:input.taskId,fromIndex:input.fromIndex,toIndex:input.toIndex,goal:p.goal,level:p.level,tasks};});
  // apply: the renderer's tasks are re-validated (defense in depth — the
  // renderer is not trusted), then applied with preservation rules.
  ipcMain.handle("task:plan-apply-proposal",async(e,input)=>{trusted(e);const p=taskRegistry.get(input&&input.planId);if(!p)throw Error("Plan not found");const tasks=parseProposal(JSON.stringify({tasks:input.tasks}));const {plan,preserved,applied,unchanged}=taskRegistry.applyProposal(input.planId,tasks,input.scope,input.taskId,input.fromIndex,input.toIndex);return {id:plan.id,status:plan.status,preserved,applied,unchanged};});
  ipcMain.on("task:subscribe",(e)=>{trusted(e);taskEventListeners.add(data=>{if(!e.sender.isDestroyed())e.sender.send("task:event",data);});e.sender.send("task:plans",taskRegistry.list());});
  // ---- Agent Management IPC (Lot 08/09/11/12) - state owned by AgentRegistry ----
  ipcMain.handle("agent:create",async(e,agentDef)=>{trusted(e);const a=agentRegistry.create(agentDef);return {id:a.id,state:a.state};});
  ipcMain.handle("agent:edit",async(e,agentId,patch)=>{trusted(e);const a=agentRegistry.edit(agentId,patch);return {id:agentId,agent:a};});
  ipcMain.handle("agent:duplicate",async(e,agentId,newId)=>{trusted(e);const a=agentRegistry.duplicate(agentId,newId);return {id:a.id,state:a.state};});
  ipcMain.handle("agent:configure",async(e,agentId,config)=>{trusted(e);const a=agentRegistry.configure(agentId,config);return {id:agentId,agent:a};});
  ipcMain.handle("agent:enable",async(e,agentId)=>{trusted(e);const a=agentRegistry.enable(agentId);return {id:agentId,state:a.state};});
  ipcMain.handle("agent:disable",async(e,agentId)=>{trusted(e);const a=agentRegistry.disable(agentId);return {id:agentId,state:a.state};});
  ipcMain.handle("agent:delete",async(e,agentId)=>{trusted(e);agentRegistry.remove(agentId);return {id:agentId};});
  ipcMain.handle("agent:import",async(e,agentDef)=>{trusted(e);const a=agentRegistry.importAgent(agentDef);return {id:a.id};});
  ipcMain.handle("agent:export",async(e,agentId)=>{trusted(e);return agentRegistry.exportAgent(agentId);});
  // Full instances (not summaries): the renderer hydrates its registry from
  // this list and keeps it fresh through agent events.
  ipcMain.handle("agent:list",async e=>{trusted(e);return agentRegistry.snapshot();});
  ipcMain.handle("agent:message",async(e,msg)=>{trusted(e);if(!msg||typeof msg.from!=="string"||typeof msg.to!=="string"||typeof msg.type!=="string")throw Error("Invalid message");const target=agentRegistry.get(msg.to);if(!target)throw Error("Target agent not found");if(!agentRegistry.get(msg.from))throw Error("Source agent not found");if(target.state==="disabled")throw Error("Target agent is disabled");routeMessage({...msg,depth:(msg.depth||0)+1,timestamp:new Date().toISOString()});return {accepted:true};});
  ipcMain.on("agent:subscribe",(e)=>{trusted(e);agentEventListeners.add(data=>{if(!e.sender.isDestroyed())e.sender.send("agent:event",data);});e.sender.send("agent:list",agentRegistry.list());});
  win.loadFile(entry);
});
app.on("window-all-closed",()=>app.quit());
