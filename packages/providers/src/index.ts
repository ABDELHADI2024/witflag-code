export type Capability = "text" | "vision" | "tools" | "stream";
export interface ModelPricing {inputMicrosPerMillion:number;outputMicrosPerMillion:number}
export interface Model { providerId:string; modelId:string; capabilities:readonly Capability[]; pricing?:ModelPricing }
export interface ProviderToolCall {id:string;name:string;argumentsJson:string}
export interface ToolDefinition {type:"function";function:{name:string;description:string;parameters:Record<string,unknown>}}
export interface ImageAttachment {mediaType:"image/png"|"image/jpeg"|"image/webp";data:string}
export interface Message { role:"system"|"user"|"assistant"|"tool"; content:string; toolCallId?:string; toolCalls?:readonly ProviderToolCall[]; images?:readonly ImageAttachment[] }
export interface Request { modelId:string; messages:readonly Message[]; signal:AbortSignal; tools?:readonly ToolDefinition[] }
export type ProviderEvent = {type:"text";text:string}|{type:"usage";inputTokens:number;outputTokens:number}|{type:"tool_call";call:ProviderToolCall}|{type:"done"};
export function encodeMessages(messages:readonly Message[]){
 return messages.map(m=>({role:m.role,content:m.images?.length?[{type:"text",text:m.content},...m.images.map(image=>({type:"image_url",image_url:{url:`data:${image.mediaType};base64,${image.data}`}}))]:m.content,...(m.toolCallId?{tool_call_id:m.toolCallId}:{}),...(m.toolCalls?{tool_calls:m.toolCalls.map(c=>({id:c.id,type:"function",function:{name:c.name,arguments:c.argumentsJson}}))}:{})}));
}
export interface Provider { readonly id:string; registerModel?(modelId:string):void; stream(request:Request):AsyncIterable<ProviderEvent> }
const validCapabilities=(caps:readonly Capability[])=>caps.every(c=>c==="text"||c==="vision"||c==="tools"||c==="stream");
const validPricing=(pricing:ModelPricing|undefined)=>pricing===undefined||(Number.isSafeInteger(pricing.inputMicrosPerMillion)&&pricing.inputMicrosPerMillion>=0&&pricing.inputMicrosPerMillion<=1000000000000&&Number.isSafeInteger(pricing.outputMicrosPerMillion)&&pricing.outputMicrosPerMillion>=0&&pricing.outputMicrosPerMillion<=1000000000000);
export class Registry {
 private readonly adapters = new Map<string,Provider>();
 private readonly models = new Map<string,Model>();
 registerModel(model:Model):void {
  if(!this.adapters.has(model.providerId)||!model.modelId.trim()||!validCapabilities(model.capabilities)||this.models.has(JSON.stringify([model.providerId,model.modelId]))||!validPricing(model.pricing))throw new Error("Invalid or duplicate model");
  this.models.set(JSON.stringify([model.providerId,model.modelId]),{...model,capabilities:[...model.capabilities],...(model.pricing?{pricing:{...model.pricing}}:{})});
  this.adapters.get(model.providerId)?.registerModel?.(model.modelId);
 }
 register(adapter:Provider, models:readonly Model[]):void {
  if(!adapter.id.trim()||this.adapters.has(adapter.id))throw new Error("Invalid or duplicate provider");
  const ids=new Set<string>();
  for(const m of models){if(m.providerId!==adapter.id||!m.modelId.trim()||!validCapabilities(m.capabilities)||ids.has(m.modelId)||!validPricing(m.pricing))throw new Error("Invalid model registration");ids.add(m.modelId);}
  this.adapters.set(adapter.id,adapter);
  for(const m of models)this.models.set(JSON.stringify([m.providerId,m.modelId]),{...m,capabilities:[...m.capabilities],...(m.pricing?{pricing:{...m.pricing}}:{})});
 }
 getModel(providerId:string,modelId:string):Model|undefined{const model=this.models.get(JSON.stringify([providerId,modelId]));return model?structuredClone(model):undefined;}
 setModelPricing(providerId:string,modelId:string,pricing:ModelPricing):void{const key=JSON.stringify([providerId,modelId]),model=this.models.get(key);if(!model||!validPricing(pricing))throw Error("Invalid model pricing");model.pricing={...pricing};}
 listProviders():readonly string[]{return [...this.adapters.keys()];}
 listModels(providerId?:string):readonly Model[]{const out:Model[]=[];for(const [key,model] of this.models){if(providerId===undefined||model.providerId===providerId)out.push(structuredClone(model));}return out;}
 unregisterModel(providerId:string,modelId:string):void{const key=JSON.stringify([providerId,modelId]);if(!this.models.has(key))throw Error("Unknown model");this.models.delete(key);const adapter=this.adapters.get(providerId);if(adapter&&!this.listModels(providerId).length){this.adapters.delete(providerId);}}
 unregisterProvider(providerId:string):void{if(!this.adapters.has(providerId))throw Error("Unknown provider");for(const [key,model] of this.models){if(model.providerId===providerId)this.models.delete(key);}this.adapters.delete(providerId);}
 resolve(providerId:string,modelId:string,required:readonly Capability[]):Provider {
  const m=this.models.get(JSON.stringify([providerId,modelId]));
  const adapter=this.adapters.get(providerId);
  if(!m||!adapter||!validCapabilities(m.capabilities)||!required.every(c=>m.capabilities.includes(c)))throw new Error("Model unavailable or incompatible");
  return adapter;
 }
}
export interface Route {providerId:string;modelId:string}
export function chooseRoute(registry:Registry, routes:readonly Route[], required:readonly Capability[], authorizedProviders:ReadonlySet<string>):Route {
 for(const route of routes){if(!authorizedProviders.has(route.providerId))continue;try{registry.resolve(route.providerId,route.modelId,required);return {...route};}catch{continue;}}
 throw new Error("No authorized compatible route");
}
