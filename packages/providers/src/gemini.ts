import {randomUUID} from "node:crypto";
import {classifyResponse} from "./availability.ts";
import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy} from "../../policy/src/index.ts";
import type {Message,Provider,ProviderEvent,Request} from "./index.ts";
import type {NativeProviderOptions} from "./anthropic.ts";
import {validImages} from "./validate.ts";
function encode(messages:readonly Message[]){
 const system=messages.filter(m=>m.role==="system").map(m=>m.content).join("\n");
 const callNames=new Map<string,string>();for(const message of messages)for(const call of message.toolCalls??[])callNames.set(call.id,call.name);
 const contents:any[]=[];
 for(const m of messages){if(m.role==="system")continue;const parts:any[]=[];if(m.content&&m.role!=="tool")parts.push({text:m.content});if(m.images)for(const image of m.images)parts.push({inline_data:{mime_type:image.mediaType,data:image.data}});if(m.toolCalls)for(const call of m.toolCalls)parts.push({functionCall:{id:call.id,name:call.name,args:JSON.parse(call.argumentsJson)}});if(m.role==="tool"){let response:any;try{response=JSON.parse(m.content)}catch{response={content:m.content}}if(!response||typeof response!=="object"||Array.isArray(response))response={content:response};parts.push({functionResponse:{id:m.toolCallId,name:callNames.get(m.toolCallId??"")??"native_tool",response}});}contents.push({role:m.role==="assistant"?"model":"user",parts});}
 return {system,contents};
}
export function createGeminiProvider(o:NativeProviderOptions):Provider{
 const base=new URL(o.endpoint);
 if(base.protocol!=="https:"||base.username||base.password||base.search||base.hash||!/^[a-z][a-z0-9-]{0,63}$/.test(o.id))throw Error("Invalid Gemini configuration");
 const origin=base.origin,policy=structuredClone(o.policy),models=new Set(o.modelIds),getKey=o.getKey,authorize=o.authorize,transport=o.transport??fetch,id=o.id;
 return {id,registerModel(modelId){if(!/^[A-Za-z0-9._:-]{1,128}$/.test(modelId))throw Error("Invalid model id");models.add(modelId);},async *stream(request){
  const signal=request.signal;signal.throwIfAborted();
  if(!models.has(request.modelId)||request.messages.length>128||Buffer.byteLength(JSON.stringify(request.messages))>6000000||request.messages.some(m=>!["system","user","assistant","tool"].includes(m.role)||typeof m.content!=="string"||!validImages(m)))throw Error("Invalid request");
  const endpoint=base.origin+base.pathname.replace(/\/$/,"")+"/models/"+encodeURIComponent(request.modelId)+":streamGenerateContent?alt=sse";
  if(!evaluatePolicy({capability:"network.request",target:origin},policy).allowed||!await authorize(request))throw Error("Provider request denied");
  signal.throwIfAborted();const key=await getKey();if(!key||/[\r\n]/.test(key))throw Error("Invalid credential");
  const encoded=encode(request.messages),body={...(encoded.system?{systemInstruction:{parts:[{text:encoded.system} ]}}:{}),contents:encoded.contents,...(request.tools?.length?{tools:[{function_declarations:request.tools.map(t=>({name:t.function.name,description:t.function.description,parameters:t.function.parameters}))}]}:{})};
  const response=await transport(endpoint,{method:"POST",redirect:"error",signal,headers:{"x-goog-api-key":key,"content-type":"application/json"},body:JSON.stringify(body)});
  if(!response.ok)throw await classifyResponse(response);
  if(!response.body||!response.headers.get("content-type")?.includes("text/event-stream")){await response.body?.cancel();throw Error("Provider response rejected");}
  yield* decodeGemini(response.body,signal);
 }};
}
async function* decodeGemini(body:ReadableStream<Uint8Array>,signal:AbortSignal):AsyncGenerator<ProviderEvent>{
 const reader=body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let buffer="",data:string[]=[],eventSize=0,total=0,ended=false;
 try{while(true){signal.throwIfAborted();const chunk=await reader.read();signal.throwIfAborted();if(chunk.done)break;total+=chunk.value.byteLength;if(total>2097152)throw Error("Stream limit");buffer+=decoder.decode(chunk.value,{stream:true});if(buffer.length>262144)throw Error("Line limit");let end:number;while((end=buffer.indexOf("\n"))>=0){const line=buffer.slice(0,end).replace(/\r$/,"");buffer=buffer.slice(end+1);if(line.startsWith("data:")){eventSize+=line.length;if(eventSize>262144)throw Error("Event limit");data.push(line.slice(5).replace(/^ /,""));}else if(line===""&&data.length){const value=JSON.parse(data.join("\n"));data=[];eventSize=0;if(value.error)throw Error("Gemini stream error");for(const candidate of value.candidates??[])for(const part of candidate.content?.parts??[]){if(typeof part.text==="string"&&part.text)yield {type:"text",text:part.text};if(part.functionCall){const call=part.functionCall;if(typeof call.name!=="string"||!call.args||typeof call.args!=="object"||Array.isArray(call.args))throw Error("Invalid tool call");yield {type:"tool_call",call:{id:typeof call.id==="string"?call.id:"gemini_"+randomUUID(),name:call.name,argumentsJson:JSON.stringify(call.args)}};}}const usage=value.usageMetadata;if(Number.isSafeInteger(usage?.promptTokenCount)&&Number.isSafeInteger(usage?.candidatesTokenCount))yield {type:"usage",inputTokens:usage.promptTokenCount,outputTokens:usage.candidatesTokenCount};if(value.candidates?.some((candidate:any)=>candidate.finishReason))ended=true;}}}
  if(!ended)throw Error("Incomplete stream");yield {type:"done"};
 }finally{try{await reader.cancel();}finally{reader.releaseLock();}}
}
