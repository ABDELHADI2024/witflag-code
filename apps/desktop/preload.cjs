const {contextBridge,ipcRenderer}=require("electron");

// IPC contract: every method exposed below maps 1:1 to a channel registered in
// main.cjs (ipcMain.handle or ipcMain.on). No ipcRenderer object is leaked to
// the renderer; only these typed functions cross the context bridge.
// The exhaustive matrix lives in docs/specifications/IPC-CONTRACTS.md and is
// enforced by apps/desktop/test/ipc-contracts.test.mjs.
function onEvent(channel,cb){
  const listener=(_e,data)=>cb(data);
  ipcRenderer.on(channel,listener);
  return ()=>ipcRenderer.removeListener(channel,listener);
}

contextBridge.exposeInMainWorld("witflag",Object.freeze({
  // Workspace and editor
  extensionCatalog:()=>ipcRenderer.invoke("extensions:catalog"),
  openWorkspace:()=>ipcRenderer.invoke("workspace:open"),
  listFiles:()=>ipcRenderer.invoke("workspace:list"),
  search:query=>ipcRenderer.invoke("workspace:search",query),
  readFile:name=>ipcRenderer.invoke("workspace:read",name),
  saveDraft:(name,replacement)=>ipcRenderer.invoke("workspace:save",name,replacement),
  gitQuery:query=>ipcRenderer.invoke("workspace:git",query),
  // Providers (BYOK, encrypted vault bound to approved endpoints)
  setProviderKey:(providerId,key,endpoint)=>ipcRenderer.invoke("provider:key:set",providerId,key,endpoint),
  providerKeyStatus:providerId=>ipcRenderer.invoke("provider:key:status",providerId),
  deleteProviderKey:providerId=>ipcRenderer.invoke("provider:key:delete",providerId),
  providerBudget:providerId=>ipcRenderer.invoke("provider:budget",providerId),
  providerUsage:()=>ipcRenderer.invoke("provider:usage:get"),
  providerChat:payload=>ipcRenderer.invoke("provider:chat",payload),
  providerCatalog:()=>ipcRenderer.invoke("provider:catalog"),
  chatStart:payload=>ipcRenderer.invoke("provider:chat:start",payload),
  chatCancel:chatId=>ipcRenderer.invoke("provider:chat:cancel",chatId),
  onChatEvent:cb=>onEvent("provider:chat:event",cb),
  // Memory, continuity and persisted plans
  memoryAppend:input=>ipcRenderer.invoke("memory:append",input),
  memoryList:(revision,limit)=>ipcRenderer.invoke("memory:list",revision,limit),
  continuitySave:input=>ipcRenderer.invoke("continuity:save",input),
  continuityLoad:missionId=>ipcRenderer.invoke("continuity:load",missionId),
  missionSavePlan:plan=>ipcRenderer.invoke("mission:save-plan",plan),
  missionLoad:missionId=>ipcRenderer.invoke("mission:load",missionId),
  missionLoadLatest:()=>ipcRenderer.invoke("mission:load-latest"),
  conversationLoad:()=>ipcRenderer.invoke("conversation:load"),
  conversationSave:(messages,providerId,modelId)=>ipcRenderer.invoke("conversation:save",messages,providerId,modelId),
  // Browser (network containment enforced in the main process)
  browserLaunch:sessionId=>ipcRenderer.invoke("browser:launch",sessionId),
  browserAct:(sessionId,action,actor)=>ipcRenderer.invoke("browser:act",sessionId,action,actor),
  browserScreenshot:sessionId=>ipcRenderer.invoke("browser:screenshot",sessionId),
  browserText:sessionId=>ipcRenderer.invoke("browser:text",sessionId),
  browserClose:sessionId=>ipcRenderer.invoke("browser:close",sessionId),
  browserPause:sessionId=>ipcRenderer.invoke("browser:pause",sessionId),
  browserResume:sessionId=>ipcRenderer.invoke("browser:resume",sessionId),
  browserMode:(sessionId,mode)=>ipcRenderer.invoke("browser:mode",sessionId,mode),
  browserNewTab:async(sessionId,url)=>(await ipcRenderer.invoke("browser:newTab",sessionId,url)).tabId,
  browserCloseTab:(sessionId,tabId)=>ipcRenderer.invoke("browser:closeTab",sessionId,tabId),
  browserSwitchTab:(sessionId,tabId)=>ipcRenderer.invoke("browser:switchTab",sessionId,tabId),
  // Task Agent (Lot 07/42)
  taskPlanCreate:plan=>ipcRenderer.invoke("task:plan-create",plan),
  taskPlanLoad:planId=>ipcRenderer.invoke("task:plan-load",planId),
  taskPlanLoadLatest:()=>ipcRenderer.invoke("task:plan-load-latest"),
  taskPlanConfirm:planId=>ipcRenderer.invoke("task:plan-confirm",planId),
  taskPlanStart:planId=>ipcRenderer.invoke("task:plan-start",planId),
  taskPlanPause:planId=>ipcRenderer.invoke("task:plan-pause",planId),
  taskPlanResume:planId=>ipcRenderer.invoke("task:plan-resume",planId),
  taskPlanCancel:planId=>ipcRenderer.invoke("task:plan-cancel",planId),
  taskPlanRetry:(planId,taskId)=>ipcRenderer.invoke("task:plan-retry",planId,taskId),
  taskPlanEdit:(planId,taskId,patch)=>ipcRenderer.invoke("task:plan-edit",planId,taskId,patch),
  taskPlanDelete:(planId,taskId)=>ipcRenderer.invoke("task:plan-delete",planId,taskId),
  taskPlanReorder:(planId,fromIndex,toIndex)=>ipcRenderer.invoke("task:plan-reorder",planId,fromIndex,toIndex),
  taskPlanRegenerate:(planId,tasks)=>ipcRenderer.invoke("task:plan-regenerate",planId,tasks),
  taskPlanSave:planId=>ipcRenderer.invoke("task:plan-save",planId),
  // Mission 08 (M08-A04): regeneration with preview.
  taskPlanSuggest:input=>ipcRenderer.invoke("task:plan-suggest",input),
  taskPlanApplyProposal:input=>ipcRenderer.invoke("task:plan-apply-proposal",input),
  onTaskEvent:cb=>onEvent("task:event",cb),
  taskPlansSubscribe:()=>ipcRenderer.send("task:subscribe"),
  // Agent Manager (Lot 08/09/10/11/12)
  agentCreate:agentDef=>ipcRenderer.invoke("agent:create",agentDef),
  agentEdit:(agentId,patch)=>ipcRenderer.invoke("agent:edit",agentId,patch),
  agentDuplicate:(agentId,newId)=>ipcRenderer.invoke("agent:duplicate",agentId,newId),
  agentConfigure:(agentId,config)=>ipcRenderer.invoke("agent:configure",agentId,config),
  agentEnable:agentId=>ipcRenderer.invoke("agent:enable",agentId),
  agentDisable:agentId=>ipcRenderer.invoke("agent:disable",agentId),
  agentDelete:agentId=>ipcRenderer.invoke("agent:delete",agentId),
  agentImport:agentDef=>ipcRenderer.invoke("agent:import",agentDef),
  agentExport:agentId=>ipcRenderer.invoke("agent:export",agentId),
  agentList:()=>ipcRenderer.invoke("agent:list"),
  agentMessage:msg=>ipcRenderer.invoke("agent:message",msg),
  onAgentEvent:cb=>onEvent("agent:event",cb),
  agentSubscribe:()=>ipcRenderer.send("agent:subscribe"),
}));