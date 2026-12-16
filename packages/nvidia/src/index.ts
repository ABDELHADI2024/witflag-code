import {classifyResponse} from "../../providers/src/availability.ts";
import {encodeMessages} from "../../providers/src/index.ts";
import {decodeEvents} from "../../providers/src/compatible.ts";
import type {Provider,Request,ProviderEvent} from "../../providers/src/index.ts";
import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy} from "../../policy/src/index.ts";

export const NVIDIA_ENDPOINT="https://integrate.api.nvidia.com/v1/chat/completions";
export const candidateModels=Object.freeze(["kimi-k3.1-pro","minimax-m3.1-flash","nemotron-3.5-super-vl-120b-a12b","laguna-xs-2.1","nemotron-3-ultra-550b-a55b"]);
export interface Options {
 readonly policy:Policy;
 readonly getKey:()=>Promise<string>;
 // Trusted host must reserve budget and authorize disclosure before returning true.
 readonly authorize:(request:Request)=>Promise<boolean>;
 readonly verifiedModelIds:ReadonlySet<string>;
 readonly transport?:typeof fetch;
}
export function createNvidiaProvider(options:Options):Provider {
 return {id:"nvidia",async *stream(request:Request):AsyncGenerator<ProviderEvent>{
  request.signal.throwIfAborted();
  if(!options.verifiedModelIds.has(request.modelId))throw new Error("Unverified model");
  if(!evaluatePolicy({capability:"network.request",target:NVIDIA_ENDPOINT},options.policy).allowed)throw new Error("Network denied");
  if(!await options.authorize(request))throw new Error("Request not authorized");
  request.signal.throwIfAborted();
  const key=await options.getKey();
  if(!key.trim()||/[\r\n]/.test(key))throw new Error("Invalid credential");
  request.signal.throwIfAborted();
  const stream = request.modelId !== "nvidia/nemotron-3.5-bolt-e4b" || Boolean(request.tools?.length);
  const response = await (options.transport ?? fetch)(NVIDIA_ENDPOINT, {
    method: "POST",
    redirect: "error",
    signal: request.signal,
    headers: {
      Accept: stream ? "text/event-stream" : "application/json",
      Authorization: "Bearer " + key,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: request.modelId,
      messages: encodeMessages(request.messages),
      stream,
      ...(request.tools?.length ? {tools: request.tools, tool_choice: "auto"} : {})
    })
  });
  if (!response.ok) throw await classifyResponse(response);
  if (!stream) {
    const result = await response.json();
    request.signal.throwIfAborted();
    const text = result?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) throw new Error("Missing NVIDIA reply");
    yield {type: "text", text};
    const usage = result.usage;
    if (usage) {
      yield {type: "usage", inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens};
    }
    yield {type: "done"};
    return;
  }
  if(!response.body||!response.headers.get("content-type")?.includes("text/event-stream"))throw new Error("Expected event stream");
  yield* parseStream(response.body,request.signal);
 }};
}
export async function* parseStream(body:ReadableStream<Uint8Array>,signal:AbortSignal):AsyncGenerator<ProviderEvent>{yield* decodeEvents(body,signal);}
export interface Gpu {name:string;memoryMiB:number;driverVersion:string}
export function parseGpuInventory(output:string):Gpu[]{
 return output.split(/\r?\n/).filter(s=>s.trim()).map(line=>{
  const parts=line.split(",").map(s=>s.trim());
  const memoryMiB=Number(parts[1]);
  if(parts.length!==3||!parts[0]||!parts[1]||!Number.isSafeInteger(memoryMiB)||memoryMiB<=0||!parts[2])throw new Error("Invalid GPU inventory");
  return {name:parts[0],memoryMiB,driverVersion:parts[2]};
 });
}
export const gpuProbeArgs=["--query-gpu=name,memory.total,driver_version","--format=csv,noheader,nounits"] as const;
export const specialistProfile=Object.freeze({id:"nvidia-specialist",domains:["GPU","CUDA","Nemotron","NIM","VRAM"],defaultMode:"read-only",instruction:"Distinguish observed hardware from estimates. Never infer CUDA toolkit installation from driver version. Hosted inference does not require a local GPU. Do not install drivers or execute commands without policy authorization."});
