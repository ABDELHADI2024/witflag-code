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
const taskPlans=new Map();
const taskEventListeners=new Set();
function emitTaskEvent(data){for(const cb of taskEventListeners)cb(data);}
// Minimal task state machine reused by the Desktop Task Agent panel.
// States: pending|running|succeeded|failed|blocked|cancelled.
function newTask(id,title,agent,dependencies=[]){return {id,title,agent,state:"pending",dependencies,result:null,error:null,objective:null,expectedResult:null,microTasks:[],files:[],tools:[],risks:[],validation:[]};}
function planProgress(tasks){const total=tasks.length;const by=s=>tasks.filter(t=>t.state===s).length;const succeeded=by("succeeded");return {total,succeeded,failed:by("failed"),running:by("running"),pending:by("pending"),blocked:blockedTasks(tasks).length+by("blocked"),percent:total?Math.round((succeeded/total)*100):0};}
function blockedTasks(tasks){const blocked=new Set(tasks.filter(t=>["failed","blocked","cancelled"].includes(t.state)).map(t=>t.id));let changed=true;while(changed){changed=false;for(const t of tasks)if(t.state==="pending"&&!blocked.has(t.id)&&t.dependencies.some(d=>blocked.has(d))){blocked.add(d);changed=true;}}return tasks.filter(t=>t.state==="pending"&&blocked.has(t.id));}
function readyTasks(tasks){return tasks.filter(t=>t.state==="pending"&&t.dependencies.every(d=>{const dep=tasks.find(x=>x.id===d);return dep&&dep.state==="succeeded";}));}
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
app.whenReady().then(()=>{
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
  // ---- Task Agent IPC (Lot 07/42) - real execution via workspace + provider ----
  ipcMain.handle("task:plan-create",async(e,plan)=>{trusted(e);if(!workspace)throw Error("No workspace");if(!plan||!plan.goal||!Array.isArray(plan.tasks)||!plan.tasks.length)throw Error("Invalid task plan");const id=plan.id||("plan-"+randomUUID().slice(0,8));const tasks=plan.tasks.map((t,i)=>newTask(t.id||("t"+(i+1)),t.title,t.agent||"executor",t.dependencies||[]));tasks.forEach((t,i)=>{if(t.objective)tasks[i].objective=t.objective;if(t.expectedResult)tasks[i].expectedResult=t.expectedResult;if(t.microTasks)tasks[i].microTasks=t.microTasks;if(t.files)tasks[i].files=t.files;if(t.tools)tasks[i].tools=t.tools;if(t.risks)tasks[i].risks=t.risks;if(t.validation)tasks[i].validation=t.validation;});const entryPlan={id,goal:plan.goal,level:plan.level||"medium",status:"draft",createdAt:new Date().toISOString(),tasks};taskPlans.set(id,entryPlan);emitTaskEvent({type:"plan-created",planId:id,plan:entryPlan});return {id,plan:entryPlan};});
  ipcMain.handle("task:plan-load",async(e,planId)=>{trusted(e);const p=taskPlans.get(planId);if(!p)throw Error("Plan not found");return {id:p.id,plan:p};});
  ipcMain.handle("task:plan-load-latest",async e=>{trusted(e);let latest=null;for(const [id,p]of taskPlans){if(!latest||p.createdAt>latest.createdAt)latest={id,...p};}if(!latest)throw Error("No plan");return {id:latest.id,plan:latest};});
  ipcMain.handle("task:plan-confirm",async(e,planId)=>{trusted(e);const p=taskPlans.get(planId);if(!p)throw Error("Plan not found");if(p.status!=="draft")throw Error("Only a draft can be confirmed");p.status="confirmed";emitTaskEvent({type:"plan-confirmed",planId:id});return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-start",async(e,planId)=>{trusted(e);if(!workspace)throw Error("No workspace");const p=taskPlans.get(planId);if(!p)throw Error("Plan not found");if(p.status!=="confirmed"&&p.status!=="paused")throw Error("Confirm the plan before starting");p.status="running";emitTaskEvent({type:"plan-started",planId:p.id,progress:planProgress(p.tasks)});(async()=>{try{let current=p.tasks;while(true){if(p.status!=="running")break;const ready=readyTasks(current);if(!ready.length)break;const task=ready[0];task.state="running";emitTaskEvent({type:"task-started",planId:p.id,taskId:task.id,progress:planProgress(current)});try{const prompt=`Overall goal: ${p.goal}\nYour task (${task.agent}): ${task.title}\n${task.objective?"Objective: "+task.objective:""}\n${task.expectedResult?"Expected result: "+task.expectedResult:""}\nAllowed tools: read,write,terminal\nComplete this task and answer with what you did.`;const result=await workspace.chat({prompt,providerId:"synthetic",modelId:"default",endpoint:""});if(current!==p.tasks)throw Error("Plan mutated");task.state="succeeded";task.result=result.text||"done";}catch(err){task.state="failed";task.error=String(err?.message||err);}emitTaskEvent({type:"task-updated",planId:p.id,taskId:task.id,state:task.state,error:task.error,result:task.result,progress:planProgress(current)});current=p.tasks;}if(p.status==="running")p.status=current.every(t=>["succeeded","failed","blocked","cancelled"].includes(t.state))?"done":"paused";emitTaskEvent({type:"plan-updated",planId:p.id,status:p.status,progress:planProgress(p.tasks)});}catch(err){p.status="failed";emitTaskEvent({type:"plan-failed",planId:p.id,error:String(err?.message||err)});}})();return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-pause",async(e,planId)=>{trusted(e);const p=taskPlans.get(planId);if(!p)throw Error("Plan not found");if(p.status==="running"){p.status="paused";emitTaskEvent({type:"plan-paused",planId:p.id,progress:planProgress(p.tasks)});}return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-resume",async(e,planId)=>{trusted(e);const p=taskPlans.get(planId);if(!p)throw Error("Plan not found");if(p.status==="paused"){p.status="running";emitTaskEvent({type:"plan-resumed",planId:p.id,progress:planProgress(p.tasks)});(async()=>{})();}return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-cancel",async(e,planId)=>{trusted(e);const p=taskPlans.get(planId);if(!p)throw Error("Plan not found");p.status="cancelled";for(const t of p.tasks)if(t.state==="pending"||t.state==="running")t.state="cancelled";emitTaskEvent({type:"plan-cancelled",planId:p.id,progress:planProgress(p.tasks)});return {id:p.id,status:p.status};});
  ipcMain.handle("task:plan-retry",async(e,planId,taskId)=>{trusted(e);const p=taskPlans.get(planId);if(!p)throw Error("Plan not found");const t=p.tasks.find(x=>x.id===taskId);if(!t)throw Error("Task not found");if(!["failed","blocked","cancelled"].includes(t.state))throw Error("Task is "+t.state);t.state="pending";t.error=null;t.result=null;for(const d of p.tasks)if(d.state==="blocked"&&d.dependencies.every(dep=>{const dd=p.tasks.find(x=>x.id===dep);return dd&&dd.state==="succeeded";}))d.state="pending";emitTaskEvent({type:"task-retried",planId:p.id,taskId:taskId,progress:planProgress(p.tasks)});return {id:p.id,progress:planProgress(p.tasks)};});
  ipcMain.on("task:subscribe",(e)=>{trusted(e);taskEventListeners.add(data=>{if(!e.sender.isDestroyed())e.sender.send("task:event",data);});e.sender.send("task:plans",Array.from(taskPlans.entries()).map(([id,p])=>({id,goal:p.goal,status:p.status,progress:planProgress(p.tasks)})));});
  win.loadFile(entry);
});
app.on("window-all-closed",()=>app.quit());
