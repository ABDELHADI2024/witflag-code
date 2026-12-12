import {classifyResponse} from "./availability.ts";
import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy} from "../../policy/src/index.ts";
import {validImages} from "./validate.ts";
import type {Message,Provider,ProviderEvent,Request} from "./index.ts";
export interface NativeProviderOptions{id:string;endpoint:string;policy:Policy;modelIds:readonly string[];getKey:()=>Promise<string>;authorize:(request:Request)=>Promise<boolean>;transport?:typeof fetch}
function toMessages(messages:readonly Message[]){
 const system=messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
 const out:any[]=[];
 for(const m of messages){
  if(m.role==="system")continue;
  if(m.role==="tool"){out.push({role:"user",content:[{type:"tool_result",tool_use_id:m.toolCallId,content:m.content}]});continue;}
  const content:any[]=[];
  if(m.content)content.push({type:"text",text:m.content});
  if(m.images)for(const image of m.images)content.push({type:"image",source:{type:"base64",media_type:image.mediaType,data:image.data}});
  if(m.toolCalls)for(const call of m.toolCalls)content.push({type:"tool_use",id:call.id,name:call.name,input:JSON.parse(call.argumentsJson)});
  out.push({role:m.role==="assistant"?"assistant":"user",content});
 }
 return {system,messages:out};
}
export function createAnthropicProvider(o:NativeProviderOptions):Provider{
 const url=new URL(o.endpoint);
 if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||!url.pathname.endsWith("/v1/messages")||!/^[a-z][a-z0-9-]{0,63}$/.test(o.id))throw Error("Invalid Anthropic configuration");
 const endpoint=url.href,origin=url.origin,models=new Set(o.modelIds),policy=structuredClone(o.policy),authorize=o.authorize,getKey=o.getKey,transport=o.transport??fetch,id=o.id;
 return {id,registerModel(modelId){if(!/^[A-Za-z0-9._:-]{1,128}$/.test(modelId))throw Error("Invalid model id");models.add(modelId);},async *stream(request){
  const signal=request.signal;signal.throwIfAborted();
  if(!models.has(request.modelId)||request.messages.length>128||Buffer.byteLength(JSON.stringify(request.messages))>6000000||request.messages.some(m=>!["system","user","assistant","tool"].includes(m.role)||typeof m.content!=="string"||!validImages(m)))throw Error("Invalid request");
  if(!evaluatePolicy({capability:"network.request",target:endpoint},policy).allowed||!await authorize(request))throw Error("Provider request denied");
  signal.throwIfAborted();const key=await getKey();if(!key||/[\r\n]/.test(key))throw Error("Invalid credential");
  const encoded=toMessages(request.messages);const body={model:request.modelId,max_tokens:8192,stream:true,...(encoded.system?{system:encoded.system}:{}),messages:encoded.messages,...(request.tools?.length?{tools:request.tools.map(t=>({name:t.function.name,description:t.function.description,input_schema:t.function.parameters})),tool_choice:{type:"auto"}}:{})};
  const response=await transport(endpoint,{method:"POST",redirect:"error",signal,headers:{"x-api-key":key,"anthropic-version":"2023-06-01","content-type":"application/json"},body:JSON.stringify(body)});
  if(!response.ok)throw await classifyResponse(response);
  if(!response.body||!response.headers.get("content-type")?.includes("text/event-stream")){await response.body?.cancel();throw Error("Provider response rejected");}
  yield* decodeAnthropic(response.body,signal);
  }};
}
async function* decodeAnthropic(body:ReadableStream<Uint8Array>,signal:AbortSignal):AsyncGenerator<ProviderEvent>{
 const reader=body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let buffer="",data:string[]=[],lineSize=0,total=0,inputTokens=0,stopped=false;
 const calls=new Map<number,{id:string;name:string;args:string}>();
 try{while(true){signal.throwIfAborted();const chunk=await reader.read();signal.throwIfAborted();if(chunk.done)break;total+=chunk.value.byteLength;if(total>2097152)throw Error("Stream limit");buffer+=decoder.decode(chunk.value,{stream:true});if(buffer.length>262144)throw Error("Line limit");let end:number;while((end=buffer.indexOf("\n"))>=0){const line=buffer.slice(0,end).replace(/\r$/,"");buffer=buffer.slice(end+1);if(line.startsWith("data:")){lineSize+=line.length;if(lineSize>262144)throw Error("Event limit");data.push(line.slice(5).replace(/^ /,""));}else if(line===""&&data.length){const payload=data.join("\n");data=[];lineSize=0;const value=JSON.parse(payload);if(value.type==="error")throw Error("Anthropic stream error");if(value.type==="message_start")inputTokens=value.message?.usage?.input_tokens??0;if(value.type==="content_block_start"&&value.content_block?.type==="tool_use"){const b=value.content_block;calls.set(value.index,{id:b.id,name:b.name,args:JSON.stringify(b.input??{})});}if(value.type==="content_block_delta"){const d=value.delta;if(d?.type==="text_delta"&&typeof d.text==="string"&&d.text)yield {type:"text",text:d.text};if(d?.type==="input_json_delta"){const c=calls.get(value.index);if(c){if(c.args==="{}")c.args="";c.args+=String(d.partial_json??"");if(Buffer.byteLength(c.args)>32768)throw Error("Tool call limit");}}}if(value.type==="message_delta"){const usage=value.usage;if(Number.isSafeInteger(usage?.output_tokens)&&usage.output_tokens>=0)yield {type:"usage",inputTokens,outputTokens:usage.output_tokens};}if(value.type==="message_stop"){for(const c of [...calls.values()]){if(!/^[a-zA-Z0-9_-]{1,128}$/.test(c.id)||!/^[a-zA-Z0-9_-]{1,64}$/.test(c.name))throw Error("Invalid tool call");const args=JSON.parse(c.args||"{}");if(!args||typeof args!=="object"||Array.isArray(args))throw Error("Invalid tool arguments");yield {type:"tool_call",call:{id:c.id,name:c.name,argumentsJson:JSON.stringify(args)}};}yield {type:"done"};stopped=true;return;}}}}
  if(!stopped)throw Error("Incomplete stream");
 }finally{try{await reader.cancel();}finally{reader.releaseLock();}}
}
