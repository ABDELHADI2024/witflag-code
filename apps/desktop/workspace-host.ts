import {Gateway} from "../../packages/gateway/src/index.ts";
import {ToolRegistry} from "../../packages/extensions/src/index.ts";
import {registerReadTools} from "../../packages/native-tools/src/index.ts";
import {registerExplorer} from "../../packages/native-tools/src/explorer.ts";
import {searchWorkspace} from "../../packages/native-tools/src/search.ts";
import type {EditProposal} from "../../packages/native-tools/src/write.ts";
import {applyEdit} from "../../packages/native-tools/src/write.ts";
import {prepareEdit} from "../../packages/native-tools/src/edit.ts";
import {createHash,randomUUID} from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import {spawn} from "node:child_process";
import {GitReader} from "../../packages/native-tools/src/git.ts";
import type {GitQuery} from "../../packages/native-tools/src/git.ts";
import {ActionJournal} from "../../packages/persistence/src/journal.ts";
import {BudgetLedger} from "../../packages/persistence/src/budget.ts";
import {safeRelative} from "../../packages/native-tools/src/index.ts";
import {Registry} from "../../packages/providers/src/index.ts";
import type {Message,Route,Capability,ModelPricing} from "../../packages/providers/src/index.ts";
import {ProviderFailure} from "../../packages/providers/src/availability.ts";
import {switchModel} from "../../packages/recovery/src/model-switch.ts";
import {UsageLedger,calculateCostMicros} from "../../packages/persistence/src/usage.ts";
import {createCompatibleProvider} from "../../packages/providers/src/compatible.ts";
import {createAnthropicProvider} from "../../packages/providers/src/anthropic.ts";
import {createGeminiProvider} from "../../packages/providers/src/gemini.ts";
import type {Policy} from "../../packages/policy/src/index.ts";
import {DEFAULT_PROVIDER_TIMEOUT_MS,runChat,streamChat,streamToolChatWithFailover} from "../../packages/integration/src/chat.ts";
import {ProjectMemory} from "../../packages/persistence/src/project-memory.ts";
import {ContinuityStore} from "../../packages/recovery/src/continuity-store.ts";
import {ToolSession} from "../../packages/native-tools/src/tool-calling.ts";

import {MissionStore} from "../../packages/persistence/src/mission-store.ts";

type OpenReference={hash:string;size:number;mtimeMs:number;ctimeMs:number;dev:number;ino:number;content:string};
const sha=(value:string)=>createHash("sha256").update(value,"utf8").digest("hex");
const isLocalHttp=(url:URL)=>url.protocol==="http:"&&["localhost","localhost.","127.0.0.1","[::1]"].includes(url.hostname);
// Conservative per-mission token quota for interactive chat missions. This is a
// hard stop on further reservations, not a billing guarantee: provider-side
// metering is outside our control (see BudgetLedger docs).
const CHAT_TOKEN_QUOTA=2000000;

export async function createWorkspace(root:string,approveSave:(proposal:EditProposal)=>Promise<boolean>,options:{dataDir?:string;getKey?:(providerId:string,endpoint:string)=>Promise<string|undefined>;approveRoute?:(providerId:string,endpoint:string)=>Promise<boolean>;approveTool?:(tool:any,input:unknown)=>Promise<boolean>}={}){
 const registry=new ToolRegistry();
 const realRoot=await fs.realpath(root);
 const workspaceId=sha(realRoot).slice(0,32);
 const dataDir=path.join(options.dataDir??path.join(os.homedir(),".witflag","workspace-data"),workspaceId);
 await fs.mkdir(dataDir,{recursive:true});
 const journal=new ActionJournal(path.join(dataDir,"audit.sqlite"));
 const budgetLedger=new BudgetLedger(path.join(dataDir,"budget.sqlite"));
 const usageLedger=new UsageLedger(path.join(dataDir,"usage.sqlite"));
 const initializedMissions=new Set<string>();
 const ensureChatBudget=(missionId:string)=>{
  if(initializedMissions.has(missionId))return;
  try{budgetLedger.initialize(missionId,0,CHAT_TOKEN_QUOTA)}catch(e){if(!String(e).includes("UNIQUE"))throw e}
  initializedMissions.add(missionId);
 };
 const gateway=new Gateway({policy:{capabilities:["workspace.read","workspace.write","terminal.execute"],workspaceRoot:realRoot},budgetMicros:0,approve:async a=>a.actor==="desktop-user"&&["workspace.read","workspace.write","terminal.execute"].includes(a.request.capability),audit:e=>journal.record(e)});
 await registerReadTools(registry,gateway,root,"desktop-user");
 await registerExplorer(registry,gateway,root,"desktop-user");
 const authorize=async(t:{id:string;source:string})=>t.source==="native"&&["native.read","native.list"].includes(t.id);
 const controller=new AbortController();
 let closePromise:Promise<void>|undefined;
 const current=realRoot;
 const candidates=[
  "C:\\Program Files\\Git\\cmd\\git.exe",
  "C:\\Program Files\\Git\\bin\\git.exe",
  "C:\\Program Files (x86)\\Git\\cmd\\git.exe"
 ];
 let gitExecutable:string|undefined;
 for(const candidate of candidates){try{await fs.access(candidate);gitExecutable=candidate;break;}catch{}}
 let git:GitReader|undefined;
 if(gitExecutable)git=new GitReader(gitExecutable,realRoot);
  const references=new Map<string,OpenReference>();
  const writeQueues=new Map<string,Promise<void>>();
  const activeOperations=new Set<Promise<unknown>>();
  const trackOperation=<T>(promise:Promise<T>):Promise<T>=>{
   activeOperations.add(promise);
   return promise.finally(()=>activeOperations.delete(promise));
  };
 const withWriteLock=async<T>(key:string,operation:()=>Promise<T>):Promise<T>=>{
  const previous=writeQueues.get(key)??Promise.resolve();
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  const tail=previous.catch(()=>{}).then(()=>gate);
  writeQueues.set(key,tail);
  await previous.catch(()=>{});
  try{return await operation();}finally{release();if(writeQueues.get(key)===tail)writeQueues.delete(key);}
 };
 const relativeTarget=(target:string)=>{
  const relative=path.relative(realRoot,target).split(path.sep).join("/");
  if(!safeRelative(relative)||path.resolve(realRoot,relative)!==target)throw Error("Invalid file path");
  return relative;
 };
 const validateTargetParent=async(name:string)=>{
  let parent=realRoot;
  for(const segment of name.split("/").slice(0,-1)){
   parent=path.join(parent,segment);const stat=await fs.lstat(parent);
   if(!stat.isDirectory()||stat.isSymbolicLink()||await fs.realpath(parent)!==parent)throw Error("Unsupported directory");
  }
 };
 const projectMemory=new ProjectMemory(path.join(dataDir,"memory.sqlite"),workspaceId);
 const continuityStore=new ContinuityStore(path.join(dataDir,"continuity.sqlite"));
 const missionStore=new MissionStore(path.join(dataDir,"missions.sqlite"));
 const providerRegistry=new Registry();
 providerRegistry.register({id:"synthetic",async *stream(request){
  // Mission 08 (M08-A04): the fixture provider simulates a well-behaved
  // structured provider for plan GENERATION prompts only (the prompt carries
  // the WITFLAG TASK PLAN GENERATION marker). This makes the whole
  // generate -> parse -> validate -> preview -> apply pipeline testable
  // offline; real providers go through the same validated pipeline. Task
  // execution and chat prompts carry no marker and are unaffected. No
  // network, no key, deterministic response.
  // Mission 08 (M08-A05): test instrumentation — an env-gated delay makes
  // synthetic responses slow enough to exercise pause/cancel mid-flight in
  // tests. The delay honours the abort signal, so it behaves like a
  // cancellable streaming response. Production runs leave it unset (0).
  const delayMs=Number(process.env.WITFLAG_SYNTHETIC_DELAY_MS||0);
  if(delayMs>0&&Number.isFinite(delayMs)){
   await new Promise((resolve,reject)=>{const timer=setTimeout(resolve,delayMs);request.signal.addEventListener("abort",()=>{clearTimeout(timer);reject(request.signal.reason??new Error("Synthetic response aborted"))},{once:true});});
  }
  const prompt=request.messages.map(m=>m.content).join("\n");
  if(prompt.includes("WITFLAG TASK PLAN GENERATION")){
   const scope=(prompt.match(/SCOPE: (\w+)/)?.[1]??"FULL").toUpperCase();
   const one={id:"t1",title:"Analyze the goal",agent:"planner",objective:"Break the goal down into verifiable steps",expectedResult:"A validated task list"};
   const two={id:"t2",title:"Execute the plan",agent:"executor",objective:"Carry out each task in order",expectedResult:"Tasks completed with evidence",dependencies:["t1"]};
   const three={id:"t3",title:"Validate the results",agent:"reviewer",objective:"Check every expected result",expectedResult:"A validation report"};
   const pool=[one,two,three];
   let tasks;
   if(scope==="TASK")tasks=[one];
   else if(scope==="RANGE"){
    // the prompt lists the positions to regenerate; propose that many tasks
    const m=prompt.match(/positions (\d+)\.\.(\d+)/);
    const count=m?Math.max(1,Math.min(3,Number(m[2])-Number(m[1])+1)):2;
    tasks=pool.slice(0,count);
   }
   else tasks=pool;
   yield {type:"text",text:JSON.stringify({tasks})};
   yield {type:"done"};
   return;
  }
  yield {type:"text",text:"Synthetic assistant reply: no real provider, API key or network request was used."};yield {type:"done"}}},[{providerId:"synthetic",modelId:"fixture",capabilities:["text","stream","tools","vision"]}]);
 const compatibleCatalog=new Map<string,{endpoint:string;modelIds:Set<string>}>();
 const compatibleChat=(input:{providerId:string;modelId:string;endpoint:string;pricing?:ModelPricing})=>{
  if(typeof input.providerId!=="string"||!/^[a-z][a-z0-9-]{0,63}$/.test(input.providerId)||typeof input.modelId!=="string"||!input.modelId.trim()||input.modelId.length>128)throw Error("Invalid provider route");
  let origin:string;try{const url=new URL(input.endpoint),localProvider=input.providerId==="ollama"||input.providerId==="lm-studio";if((url.protocol!=="https:"&&!(localProvider&&isLocalHttp(url)))||url.username||url.password||url.search||url.hash)throw Error("x");origin=url.origin;}catch{throw Error("Invalid provider endpoint");}
  if(!options.getKey)throw Error("Provider credentials unavailable");
  const existing=compatibleCatalog.get(input.providerId);
  if(existing&&(existing.endpoint!==input.endpoint))throw Error("Provider already registered with a different endpoint");
  if(!existing){
   // CTO: no automatic authorization. A route (provider + destination origin)
   // must be explicitly approved before any key can be transmitted to it. The
   // approval decision is delegated to the host so it can be shown to the user
   // and persisted for verifiability.
   if(!options.approveRoute)throw Error("Route approval unavailable");
   return options.approveRoute(input.providerId,origin).then(approved=>{
    if(approved!==true)throw Error("Provider route not approved");
    const policy:Policy={capabilities:["network.request","spending.incur"],allowedOrigins:[origin],maxSpendUsd:0.05};
    const localAnonymous=(input.providerId==="ollama"||input.providerId==="lm-studio")&&isLocalHttp(new URL(input.endpoint));
    const getCredential=async()=>{const key=await options.getKey!(input.providerId,origin);if((typeof key!=="string"||!key.trim())&&localAnonymous)return undefined;if(typeof key!=="string"||!key.trim())throw Error("Provider key not configured");return key;};
    const adapterOptions={id:input.providerId,endpoint:input.endpoint,policy,modelIds:[input.modelId],getKey:getCredential,authorize:async request=>typeof request?.modelId==="string"&&compatibleCatalog.get(input.providerId)?.modelIds.has(request.modelId)===true};
    const nativeOptions={...adapterOptions,getKey:async()=>{const key=await getCredential();if(!key)throw Error("Provider key not configured");return key;}};
    const adapter=input.providerId==="anthropic"?createAnthropicProvider(nativeOptions):input.providerId==="gemini"?createGeminiProvider(nativeOptions):createCompatibleProvider({...adapterOptions,allowAnonymous:localAnonymous});
    providerRegistry.register(adapter,[{providerId:input.providerId,modelId:input.modelId,capabilities:["text","stream","tools","vision"],...(input.pricing?{pricing:input.pricing}:{})}]);
    compatibleCatalog.set(input.providerId,{endpoint:input.endpoint,modelIds:new Set([input.modelId])});
   });
  }else{
   if(!existing.modelIds.has(input.modelId)){
    providerRegistry.registerModel({providerId:input.providerId,modelId:input.modelId,capabilities:["text","stream","tools","vision"],...(input.pricing?{pricing:input.pricing}:{})});
    existing.modelIds.add(input.modelId);
   }else providerRegistry.resolve(input.providerId,input.modelId,["text","stream"]);
   if(input.pricing)providerRegistry.setModelPricing(input.providerId,input.modelId,input.pricing);
   return Promise.resolve();
  }
 };
 const children=new Set<any>();
 const terminating=new Map<any,Promise<void>>();
 const waitForChildClose=(child:any)=>new Promise<void>(resolve=>{if(!children.has(child)){resolve();return;}child.once("close",()=>resolve());});
 const killTree=(child:any):Promise<void>=>{
  if(!child||child.pid==null||!children.has(child))return Promise.resolve();
  const existing=terminating.get(child);if(existing)return existing;
  const closing=waitForChildClose(child);
  const termination=(async()=>{
   if(child.exitCode===null&&child.signalCode===null&&process.platform==="win32"){
    await new Promise<void>(resolve=>{let killer:any;try{killer=spawn("taskkill",["/pid",String(child.pid),"/T","/F"],{windowsHide:true,shell:false});}catch{try{child.kill("SIGKILL")}catch{}resolve();return;}killer.once("error",()=>{try{child.kill("SIGKILL")}catch{}resolve();});killer.once("close",(code:number)=>{if(code!==0)try{child.kill("SIGKILL")}catch{}resolve();});});
   }else if(child.exitCode===null&&child.signalCode===null){try{child.kill("SIGKILL")}catch{}}
   await closing;
   children.delete(child);
  })().finally(()=>terminating.delete(child));
  terminating.set(child,termination);
  return termination;
 };
 const terminalHost={
  run:(command:any,signal:AbortSignal)=>new Promise<any>((resolve,reject)=>{
   signal.throwIfAborted();
   const child=spawn(command.executable,command.args,{cwd:realRoot,windowsHide:true,shell:false});
   children.add(child);child.on("close",()=>children.delete(child));
   let stdout="",stderr="",timedOut=false,settled=false;
   const timer=setTimeout(()=>{timedOut=true;killTree(child);},command.timeoutMs);
   const finish=(exitCode:number|null)=>{if(settled)return;settled=true;clearTimeout(timer);resolve({exitCode,stdout:stdout.slice(0,262144),stderr:stderr.slice(0,262144),timedOut})};
   child.stdout.on("data",chunk=>{if(Buffer.byteLength(stdout)+chunk.length<=262144)stdout+=chunk.toString("utf8")});
   child.stderr.on("data",chunk=>{if(Buffer.byteLength(stderr)+chunk.length<=262144)stderr+=chunk.toString("utf8")});
   child.on("error",reject);child.on("close",code=>finish(code));
   signal.addEventListener("abort",()=>{timedOut=true;killTree(child)}, {once:true});
  })
 };
 return {
   close:()=>closePromise??=(async()=>{controller.abort();await Promise.allSettled([...activeOperations]);await Promise.allSettled(Array.from(children,child=>killTree(child)));let closeError:any;for(const closeStore of [()=>journal.close(),()=>projectMemory.close(),()=>continuityStore.close(),()=>missionStore.close(),()=>budgetLedger.close(),()=>usageLedger.close()]){try{closeStore()}catch(error){closeError??=error;}}if(closeError)throw closeError;})(),
   syntheticChat:(prompt:string)=>trackOperation(runChat({route:{providerId:"synthetic",modelId:"fixture"},messages:[{role:"user",content:prompt}],maxOutputBytes:4096},providerRegistry,async()=>true,controller.signal)),
   chat:(input:{prompt:string;providerId:string;modelId:string;endpoint?:string;pricing?:ModelPricing})=>{
    if(typeof input?.prompt!=="string"||!input.prompt.trim()||input.prompt.length>32768)throw Error("Invalid prompt");
    if(input.providerId==="synthetic")return trackOperation(runChat({route:{providerId:"synthetic",modelId:"fixture"},messages:[{role:"user",content:input.prompt}],maxOutputBytes:16384},providerRegistry,async()=>true,controller.signal));
   if(!input.endpoint)throw Error("Provider endpoint required");
   const prepared=compatibleChat({providerId:input.providerId,modelId:input.modelId,endpoint:input.endpoint,pricing:input.pricing});
   const execute=async()=>{
    controller.signal.throwIfAborted();
    // CTO: BudgetLedger is wired into the runtime. Each provider chat reserves
    // an estimated token budget before the request and settles the observed
    // usage afterwards. Recorded amounts reflect observed usage; they are not
    // a guarantee of provider billing.
    const missionId=`chat-${input.providerId}`;
    ensureChatBudget(missionId);
    const requestId=randomUUID();
    const estTokens=Math.ceil(Buffer.byteLength(input.prompt,"utf8")/4)*3+8192;
    budgetLedger.reserve({missionId,agentId:"desktop-user",taskId:"chat",requestId,costMicros:0,tokens:estTokens});
    const result=await runChat({route:{providerId:input.providerId,modelId:input.modelId},messages:[{role:"user",content:input.prompt}],maxOutputBytes:16384},providerRegistry,async()=>true,controller.signal);
    if(result.usage){const actual=result.usage.inputTokens+result.usage.outputTokens;budgetLedger.settle({missionId,requestId,actualCostMicros:0,actualTokens:actual})}
    return result;
   };
   return Promise.resolve(prepared).then(execute);
  },
  chatStream:(input:{prompt?:string;messages?:readonly Message[];providerId:string;modelId:string;endpoint?:string;pricing?:ModelPricing},emit:(event:any)=>void)=>{
   if(typeof input?.providerId!=="string"||typeof input?.modelId!=="string")throw Error("Invalid provider route");
   let messages:readonly Message[];
   if(Array.isArray(input.messages))messages=input.messages;
   else if(typeof input.prompt==="string"&&input.prompt.trim())messages=[{role:"user",content:input.prompt}];
   else throw Error("Invalid chat request");
   controller.signal.throwIfAborted();
   const child=new AbortController();
   const onAbort=()=>child.abort();controller.signal.addEventListener("abort",onAbort,{once:true});
   const emitSafe=(event:any)=>{try{emit(event)}catch{}};
   const run=async()=>{
    if(input.providerId==="synthetic"){
     let text="";
     for await(const ev of streamChat({route:{providerId:"synthetic",modelId:"fixture"},messages,maxOutputBytes:16384},providerRegistry,async()=>true,child.signal)){emitSafe(ev);if(ev.type==="text")text=ev.text;}
     return;
    }
    if(!input.endpoint)throw Error("Provider endpoint required");
    await Promise.resolve(compatibleChat({providerId:input.providerId,modelId:input.modelId,endpoint:input.endpoint}));
    child.signal.throwIfAborted();
    const missionId=`chat-${input.providerId}`;
    ensureChatBudget(missionId);
    const requestId=randomUUID();
    const estTokens=Math.ceil(Buffer.byteLength(JSON.stringify(messages),"utf8")/4)*3+8192;
    budgetLedger.reserve({missionId,agentId:"desktop-user",taskId:"chat",requestId,costMicros:0,tokens:estTokens});
    let usage:{inputTokens:number;outputTokens:number}|undefined,finalRoute:Route={providerId:input.providerId,modelId:input.modelId};
    const toolSession=new ToolSession(registry,{authorize:async(tool,args)=>tool.source==="native"&&["native.read","native.list"].includes(tool.id)&&options.approveTool?await options.approveTool(tool,args):false,disclose:async(_tool,result)=>{const content=JSON.stringify(result);if(typeof content!=="string"||Buffer.byteLength(content)>65536)throw Error("Tool disclosure limit");return content;}},registry.list().filter(t=>t.source==="native"&&["native.read","native.list"].includes(t.id)).map(t=>t.id));
    const selectFallback=async(input:{failedRoute:Route;messages:readonly Message[];required:readonly Capability[];failure:unknown;signal:AbortSignal}):Promise<Route|undefined>=>{
     if(controller.signal.aborted)return undefined;
     let failure=input.failure;
     if(!(failure instanceof ProviderFailure)&&((failure as any)?.name==="TimeoutError"||(failure instanceof TypeError)))failure=new ProviderFailure("unavailable");
     if(!(failure instanceof ProviderFailure)||!["quota_exhausted","rate_limited","unavailable"].includes(failure.kind))return undefined;
     const saved=continuityStore.load(workspaceId,"desktop-chat");
     if(!saved||saved.checkpoint.workspaceId!==workspaceId||JSON.stringify(saved.route)!==JSON.stringify(input.failedRoute)||JSON.stringify(saved.messages.filter(m=>m.role!=="system"))!==JSON.stringify(input.messages))return undefined;
     const scope={workspaceId:saved.checkpoint.workspaceId,missionId:saved.checkpoint.missionId,revision:saved.checkpoint.revision,fingerprint:saved.checkpoint.fingerprint};
     for(const [providerId,record] of compatibleCatalog){
      for(const modelId of record.modelIds){
       const destination={providerId,modelId};
       if(providerId===input.failedRoute.providerId&&modelId===input.failedRoute.modelId)continue;
       try{providerRegistry.resolve(providerId,modelId,input.required);}catch{continue;}
       try{
        await switchModel({scope,expectedSequence:saved.checkpoint.sequence,destination,required:input.required,maxTransferBytes:6000000},continuityStore,providerRegistry,{
         currentScope:()=>scope,isIdle:()=>!input.signal.aborted,
         authorize:async transfer=>!input.signal.aborted&&sha(transfer.payload)===transfer.sha256&&compatibleCatalog.get(transfer.destination.providerId)?.modelIds.has(transfer.destination.modelId)===true
        },input.signal);
        return destination;
       }catch{if(input.signal.aborted)return undefined;}
      }
     }
     return undefined;
    };
    for await(const ev of streamToolChatWithFailover({route:{providerId:input.providerId,modelId:input.modelId},messages,maxOutputBytes:16384},providerRegistry,async()=>true,toolSession,child.signal,selectFallback,DEFAULT_PROVIDER_TIMEOUT_MS)){
     if(ev.type==="continuity"&&ev.status==="switching")finalRoute=ev.to;
     if(ev.type==="usage")usage={inputTokens:ev.inputTokens,outputTokens:ev.outputTokens};
     if(ev.type==="done"&&ev.usage){
      usage=ev.usage;
      const model=providerRegistry.getModel(finalRoute.providerId,finalRoute.modelId);
      const costMicros=model?.pricing?calculateCostMicros(ev.usage.inputTokens,ev.usage.outputTokens,model.pricing):null;
      usageLedger.record({workspaceId,sessionId:"desktop-chat",requestId,providerId:finalRoute.providerId,modelId:finalRoute.modelId,inputTokens:ev.usage.inputTokens,outputTokens:ev.usage.outputTokens,costMicros,createdAt:Date.now()});
      const workspaceTotals=usageLedger.summary(workspaceId),sessionTotals=usageLedger.summary(workspaceId,"desktop-chat");
      emitSafe({...ev,usage:{...ev.usage,costMicros,workspaceCostMicros:workspaceTotals.costMicros,sessionCostMicros:sessionTotals.costMicros,unpricedRequests:workspaceTotals.unpricedRequests}});
     }else emitSafe(ev);
    }
    if(usage){const actual=usage.inputTokens+usage.outputTokens;budgetLedger.settle({missionId,requestId,actualCostMicros:0,actualTokens:actual})}
   };
    const result=run().catch(error=>{emitSafe({type:"error",message:String(error?.message??error)});throw error;}).finally(()=>controller.signal.removeEventListener("abort",onAbort));
    return {cancel:()=>child.abort(),result:trackOperation(result)};
  },
  usageSummary:()=>({workspace:usageLedger.summary(workspaceId),session:usageLedger.summary(workspaceId,"desktop-chat")}),
  budgetRemaining:(providerId:string)=>{if(typeof providerId!=="string"||!/^[a-z][a-z0-9-]{0,63}$/.test(providerId))throw Error("Invalid provider");return budgetLedger.remaining(`chat-${providerId}`)},
  providerCatalog:()=>[{providerId:"synthetic",modelId:"fixture",configured:true},...Array.from(compatibleCatalog,([providerId,v])=>({providerId,endpoint:v.endpoint,modelIds:Array.from(v.modelIds),configured:true}))],
  memoryAppend:(input:{id:string;kind:"fact"|"decision"|"incident"|"summary";revision:string;sourceId:string;text:string;createdAt:number})=>projectMemory.append(workspaceId,input),
  memoryList:(revision:string,limit:number)=>projectMemory.list(workspaceId,revision,limit),
  continuitySave:(input:any)=>continuityStore.save(input),
  continuityLoad:(missionId:string)=>continuityStore.load(workspaceId,missionId),
  missionSavePlan:(plan:any)=>missionStore.savePlan(workspaceId,plan),
  missionLoad:(missionId:string)=>missionStore.load(workspaceId,missionId),
  missionLoadLatest:()=>missionStore.latest(workspaceId),
  missionRuntimeHooks:(missionId:string)=>({onTransition:(event:any,tasks:readonly any[])=>missionStore.recordTransition(workspaceId,event,tasks),onComplete:(result:any)=>missionStore.recordResult(workspaceId,missionId,result)}),
  list:()=>registry.call("native.list",{},authorize,controller.signal),
  read:async(name:string)=>{
   const text=await registry.call("native.read",{name},authorize,controller.signal);
   if(!safeRelative(name))throw Error("Invalid file");
   const target=path.join(realRoot,name);
   const stat=await fs.lstat(target);
   if(!stat.isFile()||stat.isSymbolicLink()||await fs.realpath(target)!==target)throw Error("Unsupported file");
   references.set(name,{hash:sha(text),size:stat.size,mtimeMs:stat.mtimeMs,ctimeMs:stat.ctimeMs,dev:stat.dev,ino:stat.ino,content:text});
   return text;
  },
  search:(query:string)=>searchWorkspace(registry,query,authorize,controller.signal),
  git:async(query:GitQuery)=>{
   if(!git)throw Error("Git executable unavailable");
   return git.query(query,"desktop-user",gateway,terminalHost,controller.signal);
  },
  conversationLoad:()=>{
   const snapshot=continuityStore.load(workspaceId,"desktop-chat");
   if(!snapshot)return undefined;
   return {messages:snapshot.messages.filter(m=>m.role!=="system"),route:snapshot.route,sequence:snapshot.checkpoint.sequence};
  },
  conversationSave:(messages:readonly Message[],route:{providerId:string;modelId:string})=>{
   const currentSnapshot=continuityStore.load(workspaceId,"desktop-chat");
   const sequence=(currentSnapshot?.checkpoint.sequence??0)+1;
   continuityStore.save({checkpoint:{workspaceId,missionId:"desktop-chat",revision:"desktop-chat-v1",fingerprint:workspaceId,sequence,tasks:[]},route,goal:"Desktop conversation",messages:[...messages],uncertainCallIds:[]});
   return {saved:true,sequence};
  },
  save:(name:string,replacement:string):Promise<unknown>=>trackOperation((async()=>{
   if(!safeRelative(name)||typeof replacement!=="string"||Buffer.byteLength(replacement)>1048576||replacement.includes("\0"))throw Error("Invalid save request");
   const reference=references.get(name);if(!reference)throw Error("Read the file before saving");
   const proposal=await prepareEdit(registry,name,reference.content,replacement,authorize,controller.signal);
   const operationId=randomUUID();
   const currentFile=async(target:string,signal:AbortSignal)=>{
    signal.throwIfAborted();const relative=relativeTarget(target);
    await validateTargetParent(relative);
    return registry.call("native.read",{name:relative},authorize,signal);
   };
   const result=await applyEdit(gateway,{
    approve:approveSave,
    checkpoint:async()=>{
     await journal.record({id:operationId,actor:"desktop-user",toolId:"native.write",costMicros:0,status:"started"});
     return operationId;
    },
    read:currentFile,
    compareAndReplace:async(target,expected,next,signal)=>{
     const relative=relativeTarget(target);
     await withWriteLock(relative,async()=>{
      signal.throwIfAborted();await validateTargetParent(relative);
      const targetStat=await fs.lstat(target);
      if(!targetStat.isFile()||targetStat.isSymbolicLink()||targetStat.nlink!==1||await fs.realpath(target)!==target)throw Error("Unsupported file");
      if(await currentFile(target,signal)!==expected)throw Error("File changed before save");
      const temp=path.join(path.dirname(target),".witflag-"+randomUUID()+".tmp");
      let handle:any;
      try{
       handle=await fs.open(temp,"wx",targetStat.mode&0o777);
       await handle.writeFile(next,"utf8");await handle.sync();await handle.close();handle=undefined;
       signal.throwIfAborted();
       const latest=await fs.lstat(target);
       if(!latest.isFile()||latest.isSymbolicLink()||latest.nlink!==1||latest.dev!==targetStat.dev||latest.ino!==targetStat.ino||latest.size!==targetStat.size||latest.mtimeMs!==targetStat.mtimeMs||latest.ctimeMs!==targetStat.ctimeMs||await currentFile(target,signal)!==expected)throw Error("File changed before atomic replacement");
       // Same-directory rename is atomic; the in-process queue serializes this app's writers.
       // External processes can still race between the final identity check and rename.
       await fs.rename(temp,target);
      }catch(error){if(handle)await handle.close().catch(()=>{});await fs.unlink(temp).catch(()=>{});throw error;}
     });
    }
   },realRoot,"desktop-user",proposal,controller.signal);
   await journal.record({id:operationId,actor:"desktop-user",toolId:"native.write",costMicros:0,status:"returned"});
   const saved=await currentFile(path.join(realRoot,name),controller.signal);
   const stat=await fs.lstat(path.join(realRoot,name));
    references.set(name,{hash:sha(saved),size:stat.size,mtimeMs:stat.mtimeMs,ctimeMs:stat.ctimeMs,dev:stat.dev,ino:stat.ino,content:saved});
    return result;
  })())
 };
}
