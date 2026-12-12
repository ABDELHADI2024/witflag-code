import type {Registry,Route,Message,Request,ToolDefinition,ProviderToolCall,Capability} from "../../providers/src/index.ts";
import {ToolSession} from "../../native-tools/src/tool-calling.ts";
export interface ChatUsage{inputTokens:number;outputTokens:number}
const validImage=(image:any)=>!!image&&["image/png","image/jpeg","image/webp"].includes(image.mediaType)&&typeof image.data==="string"&&image.data.length<=2796204&&image.data.length%4===0&&/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image.data);
const validImages=(message:Message)=>message.images===undefined||(message.role==="user"&&Array.isArray(message.images)&&message.images.length>0&&message.images.length<=4&&message.images.every(validImage));
export type StreamEvent={type:"text";text:string}|{type:"usage";inputTokens:number;outputTokens:number}|{type:"tool_call";call:ProviderToolCall}|{type:"tool";toolId:string;status:"started"|"returned"|"failed"}|{type:"continuity";from:Route;to:Route;reason:string;status:"switching"|"resumed"|"failed"}|{type:"done";text:string;usage?:ChatUsage;transcript?:readonly Message[]};
export async function runChat(input:{route:Route;messages:readonly Message[];maxOutputBytes:number;tools?:readonly ToolDefinition[]},registry:Registry,authorize:(request:{route:Route;messages:readonly Message[];maxOutputBytes:number},signal:AbortSignal)=>Promise<boolean>,signal:AbortSignal){
 let text="",usage:ChatUsage|undefined,done=false;
 for await(const event of streamChat(input,registry,authorize,signal)){
  if(event.type==="text")text=event.text;
  else if(event.type==="usage")usage={inputTokens:event.inputTokens,outputTokens:event.outputTokens};
  else if(event.type==="done"){done=true;usage=event.usage??usage;}
 }
 if(!done)throw Error("Incomplete chat");
 return {text,route:{...structuredClone(input.route)},completed:true as const,usage};
}
/**
 * Progressive streaming variant of runChat: yields text as it arrives so the
 * UI can render incrementally. Cancellation is real: once the caller aborts
 * the signal, the underlying provider stream is cancelled through the
 * provider's transport signal and no further events are yielded.
 */
export async function* streamChat(input:{route:Route;messages:readonly Message[];maxOutputBytes:number;tools?:readonly ToolDefinition[]},registry:Registry,authorize:(request:{route:Route;messages:readonly Message[];maxOutputBytes:number},signal:AbortSignal)=>Promise<boolean>,signal:AbortSignal):AsyncGenerator<StreamEvent>{
 const q=structuredClone(input);
 if(!Number.isSafeInteger(q.maxOutputBytes)||q.maxOutputBytes<1||q.maxOutputBytes>262144||!Array.isArray(q.messages)||q.messages.length<1||q.messages.length>64||q.messages.some(m=>!["system","user","assistant","tool"].includes(m.role)||typeof m.content!=="string"||(m.role!=="assistant"&&!m.content.trim())||Buffer.byteLength(m.content)>32768||(m.role==="tool"&&!m.toolCallId)||!validImages(m))||Buffer.byteLength(JSON.stringify(q.messages))>6000000||!["user","tool"].includes(q.messages.at(-1)?.role??""))throw Error("Invalid chat request");
 signal.throwIfAborted();
 const hasImages=q.messages.some(message=>message.images?.length);
 const required=["text","stream",...(q.tools?.length?["tools"]:[]),...(hasImages?["vision"]:[])] as const;
 const provider=registry.resolve(q.route.providerId,q.route.modelId,required);
 if((await authorize(structuredClone(q),signal))!==true)throw Error("Chat denied");
 signal.throwIfAborted();
 if(registry.resolve(q.route.providerId,q.route.modelId,required)!==provider)throw Error("Provider changed");
 const request:Request={modelId:q.route.modelId,messages:structuredClone(q.messages),signal,tools:q.tools?structuredClone(q.tools):undefined};
 let text="",usage:ChatUsage|undefined;
 try{
  for await(const event of provider.stream(request)){
   signal.throwIfAborted();
   if(event.type==="text"){if(typeof event.text!=="string"||Buffer.byteLength(text)+Buffer.byteLength(event.text)>q.maxOutputBytes)throw Error("Chat output limit");text+=event.text;yield {type:"text",text};}
   else if(event.type==="usage"){if(Number.isSafeInteger(event.inputTokens)&&Number.isSafeInteger(event.outputTokens)){usage={inputTokens:event.inputTokens,outputTokens:event.outputTokens};yield {type:"usage",...usage};}}
   else if(event.type==="tool_call"){if(!q.tools?.length)throw Error("Unexpected provider tool call");yield {type:"tool_call",call:structuredClone(event.call)};}
   else if(event.type==="done"){yield {type:"done",text,usage};return;}
  }
 }finally{signal.throwIfAborted();}
 throw Error("Incomplete stream");
}

export async function* streamToolChat(input:{route:Route;messages:readonly Message[];maxOutputBytes:number},registry:Registry,authorize:(request:{route:Route;messages:readonly Message[];maxOutputBytes:number},signal:AbortSignal)=>Promise<boolean>,session:ToolSession,signal:AbortSignal):AsyncGenerator<StreamEvent>{
 const messages=structuredClone(input.messages);let totalInput=0,totalOutput=0,calls=0;
 const definitions:ToolDefinition[]=session.catalog().map(t=>({type:"function",function:{name:t.id.replace(/\./g,"_"),description:t.description,parameters:{type:"object",additionalProperties:true}}}));
 const idByName=new Map(definitions.map(t=>[t.function.name,t.function.name.replace(/_/g,".")]));
 if(idByName.size!==definitions.length)throw Error("Ambiguous provider tool names");
 if(!definitions.length)throw Error("No authorized tools");
 for(let round=0;round<9;round++){
  signal.throwIfAborted();let text="",usage:ChatUsage|undefined;const requested:ProviderToolCall[]=[];
  for await(const event of streamChat({...input,messages,tools:definitions},registry,authorize,signal)){
   if(event.type==="text"){text=event.text;yield event;}
   else if(event.type==="usage"){totalInput+=event.inputTokens;totalOutput+=event.outputTokens;usage={inputTokens:totalInput,outputTokens:totalOutput};yield {type:"usage",...usage};}
   else if(event.type==="tool_call")requested.push(event.call);
  }
  if(!requested.length){messages.push({role:"assistant",content:text});yield {type:"done",text,usage,transcript:structuredClone(messages)};return;}
  calls+=requested.length;if(calls>16)throw Error("Tool call limit");
  messages.push({role:"assistant",content:text,toolCalls:structuredClone(requested)});
  for(const call of requested){
   const toolId=idByName.get(call.name);if(!toolId)throw Error("Unlisted provider tool");
   yield {type:"tool",toolId,status:"started"};
   const result=await session.call({id:call.id,toolId,argumentsJson:call.argumentsJson},signal);
   yield {type:"tool",toolId,status:result.status};
   messages.push({role:"tool",toolCallId:result.id,content:result.content});
  }
 }
 throw Error("Tool turn limit");
}

export const DEFAULT_PROVIDER_TIMEOUT_MS=60000;
export async function* streamToolChatWithFailover(input:{route:Route;messages:readonly Message[];maxOutputBytes:number},registry:Registry,authorize:(request:{route:Route;messages:readonly Message[];maxOutputBytes:number},signal:AbortSignal)=>Promise<boolean>,session:ToolSession,signal:AbortSignal,selectFallback:(input:{failedRoute:Route;messages:readonly Message[];required:readonly Capability[];failure:unknown;signal:AbortSignal})=>Promise<Route|undefined>,timeoutMs=DEFAULT_PROVIDER_TIMEOUT_MS):AsyncGenerator<StreamEvent>{
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>300000)throw Error("Invalid provider timeout");
 const original={...input.route};let route={...input.route},switched=false,reason="";
 const required:Capability[]=["text","stream","tools",...(input.messages.some(message=>message.images?.length)?["vision" as const]:[])];
 while(true){
  const attemptSignal=AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)]);
  let exposed=false,usage:ChatUsage|undefined,completion:Extract<StreamEvent,{type:"done"}>|undefined;
  try{
   for await(const event of streamToolChat({...input,route},registry,authorize,session,attemptSignal)){
    signal.throwIfAborted();
    if(event.type==="text"){if(event.text)exposed=true;yield event;}
    else if(event.type==="tool"){exposed=true;yield event;}
    else if(event.type==="usage")usage={inputTokens:event.inputTokens,outputTokens:event.outputTokens};
    else if(event.type==="done")completion=event;
   }
   if(!completion)throw Error("Incomplete chat");
   if(usage)yield {type:"usage",...usage};
   if(switched)yield {type:"continuity",from:original,to:route,reason,status:"resumed"};
   yield completion;return;
  }catch(error){
   if(switched){yield {type:"continuity",from:original,to:route,reason,status:"failed"};throw error;}
   if(exposed)throw error;
   signal.throwIfAborted();
   const destination=await selectFallback({failedRoute:route,messages:structuredClone(input.messages),required:[...required],failure:error,signal});
   signal.throwIfAborted();
   if(!destination)throw error;
   route={providerId:destination.providerId,modelId:destination.modelId};
   reason=String((error as any)?.kind??((error as any)?.name==="TimeoutError"?"timeout":"provider_unavailable")).slice(0,64);
   switched=true;
   yield {type:"continuity",from:original,to:route,reason,status:"switching"};
  }
 }
}
