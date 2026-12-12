import {classifyResponse} from "./availability.ts";
import {encodeMessages} from "./index.ts";
import type {Provider,Request,ProviderEvent,Message} from "./index.ts";
import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy} from "../../policy/src/index.ts";
import {validImages} from "./validate.ts";
export interface CompatibleOptions{
 id:string;endpoint:string;policy:Policy;modelIds:readonly string[];
 getKey:()=>Promise<string|undefined>;authorize:(request:Request)=>Promise<boolean>;transport?:typeof fetch;allowAnonymous?:boolean;
}
export function createCompatibleProvider(o:CompatibleOptions):Provider{
 const url=new URL(o.endpoint);
 const localHttp=url.protocol==="http:"&&["localhost","localhost.","127.0.0.1","[::1]"].includes(url.hostname);
 if((url.protocol!=="https:"&&!(o.allowAnonymous===true&&localHttp))||o.allowAnonymous===true&&!localHttp||url.username||url.password||url.search||url.hash||!/^[a-z][a-z0-9-]{0,63}$/.test(o.id))throw Error("Invalid provider configuration");
 const endpoint=url.href,policy=structuredClone(o.policy),models=new Set(o.modelIds),id=o.id,getKey=o.getKey,authorize=o.authorize,transport=o.transport??fetch;
 return {id,registerModel(modelId:string){if(!/^[A-Za-z0-9._:-]{1,128}$/.test(modelId))throw Error("Invalid model id");models.add(modelId);},async *stream(input){
  const signal=input.signal;signal.throwIfAborted();
  const modelId=input.modelId,messages=structuredClone(input.messages);
  if(!models.has(modelId)||!Array.isArray(messages)||messages.length>128||messages.some(m=>!["system","user","assistant","tool"].includes(m.role)||typeof m.content!=="string"||(m.role==="tool"&&typeof m.toolCallId!=="string")||!validImages(m))||Buffer.byteLength(JSON.stringify(messages))>6000000||input.tools!==undefined&&(!Array.isArray(input.tools)||input.tools.length>64))throw Error("Invalid request");
  if(!evaluatePolicy({capability:"network.request",target:endpoint},policy).allowed||!await authorize({modelId,messages:structuredClone(messages),signal}))throw Error("Provider request denied");
  signal.throwIfAborted();const key=await getKey();
  if(key!==undefined&&(typeof key!=="string"||!key.trim()||/[\r\n]/.test(key))||key===undefined&&o.allowAnonymous!==true)throw Error("Invalid credential");
  signal.throwIfAborted();
  const response=await transport(endpoint,{method:"POST",redirect:"error",signal,headers:{...(key?{Authorization:"Bearer "+key}:{}),"Content-Type":"application/json"},body:JSON.stringify({model:modelId,messages:encodeMessages(messages),stream:true,n:1,stream_options:{include_usage:true},...(input.tools?.length?{tools:input.tools,tool_choice:"auto"}:{})})});
  if(!response.ok){const failure=await classifyResponse(response);throw failure;}
  if(!response.body||!response.headers.get("content-type")?.includes("text/event-stream")){await response.body?.cancel();throw Error("Provider response rejected");}
  yield* decodeEvents(response.body,signal);
 }};
}
export async function* decodeEvents(body:ReadableStream<Uint8Array>,signal:AbortSignal):AsyncGenerator<ProviderEvent>{
 const reader=body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let buffer="",data:string[]=[],size=0,total=0;
 const calls=new Map<number,{id:string;name:string;args:string}>();
 try{while(true){
  signal.throwIfAborted();const chunk=await reader.read();signal.throwIfAborted();if(chunk.done)break;
  total+=chunk.value.byteLength;if(total>2097152)throw Error("Stream limit");
  buffer+=decoder.decode(chunk.value,{stream:true});if(buffer.length>262144)throw Error("Line limit");
  let end:number;while((end=buffer.indexOf("\n"))>=0){
   const line=buffer.slice(0,end).replace(/\r$/,"");buffer=buffer.slice(end+1);
   if(line.startsWith("data:")){size+=line.length;if(size>262144)throw Error("Event limit");data.push(line.slice(5).replace(/^ /,""));}
   else if(line===""&&data.length){
    const payload=data.join("\n");data=[];size=0;
    if(payload==="[DONE]"){
     for(const [,c] of [...calls.entries()].sort((a,b)=>a[0]-b[0])){
      if(!/^[a-zA-Z0-9_-]{1,128}$/.test(c.id)||!/^[a-zA-Z0-9_-]{1,64}$/.test(c.name)||Buffer.byteLength(c.args)>32768)throw Error("Invalid tool call");
      const args=JSON.parse(c.args);if(!args||typeof args!=="object"||Array.isArray(args))throw Error("Invalid tool arguments");
      yield {type:"tool_call",call:{id:c.id,name:c.name,argumentsJson:c.args}};
     }
     yield {type:"done"};return;
    }
    const v=JSON.parse(payload);if(!v||v.error)throw Error("Provider stream error");
    const delta=v.choices?.[0]?.delta;
    if(Array.isArray(delta?.tool_calls))for(const part of delta.tool_calls){
     const i=part?.index;if(!Number.isSafeInteger(i)||i<0||i>=16)throw Error("Invalid tool call index");
     const c=calls.get(i)??{id:"",name:"",args:""};
     if(typeof part.id==="string")c.id+=part.id;
     if(typeof part.function?.name==="string")c.name+=part.function.name;
     if(typeof part.function?.arguments==="string")c.args+=part.function.arguments;
     if(c.id.length>128||c.name.length>64||Buffer.byteLength(c.args)>32768)throw Error("Tool call limit");calls.set(i,c);
    }
    const text=delta?.content;if(typeof text==="string"&&text)yield {type:"text",text};
    const u=v.usage;if(Number.isSafeInteger(u?.prompt_tokens)&&u.prompt_tokens>=0&&Number.isSafeInteger(u?.completion_tokens)&&u.completion_tokens>=0)yield {type:"usage",inputTokens:u.prompt_tokens,outputTokens:u.completion_tokens};
   }
  }
 }throw Error("Incomplete stream");}finally{try{await reader.cancel();}finally{reader.releaseLock();}}
}