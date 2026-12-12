import {validate,assessResume} from "../../persistence/src/index.ts";
import type {Checkpoint} from "../../persistence/src/index.ts";
import type {Message,Route} from "../../providers/src/index.ts";
export interface ContinuitySnapshot {
 checkpoint:Checkpoint; route:Route; goal:string; messages:Message[];
 uncertainCallIds:string[];
}
const bounded=(v:unknown,max:number):v is string=>typeof v==="string"&&v.trim().length>0&&Buffer.byteLength(v)<=max;
export function snapshotContinuity(input:ContinuitySnapshot):ContinuitySnapshot{
 const s=structuredClone(input);validate(s.checkpoint);
 if(!bounded(s.goal,32768)||!bounded(s.route?.providerId,256)||!bounded(s.route?.modelId,256)||!Array.isArray(s.messages)||s.messages.length>128||!Array.isArray(s.uncertainCallIds)||s.uncertainCallIds.length>128)throw Error("Invalid continuity snapshot");
 const messages=s.messages.map(m=>{if(!["system","user","assistant","tool"].includes(m.role)||!bounded(m.content,65536)||(m.role==="tool"&&!bounded(m.toolCallId,128))||(m.images!==undefined&&(m.role!=="user"||!Array.isArray(m.images)||m.images.length>4||m.images.some(image=>!["image/png","image/jpeg","image/webp"].includes(image.mediaType)||!bounded(image.data,2796204)||image.data.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image.data)))))throw Error("Invalid message");return {role:m.role,content:m.content,...(m.toolCallId?{toolCallId:m.toolCallId}:{}),...(m.toolCalls?{toolCalls:m.toolCalls.map(c=>({id:c.id,name:c.name,argumentsJson:c.argumentsJson}))}:{}),...(m.images?{images:m.images.map(image=>({mediaType:image.mediaType,data:image.data}))}:{})};});
 if(!s.uncertainCallIds.every(id=>bounded(id,128))||new Set(s.uncertainCallIds).size!==s.uncertainCallIds.length)throw Error("Invalid uncertain calls");
 const output={checkpoint:{workspaceId:s.checkpoint.workspaceId,missionId:s.checkpoint.missionId,revision:s.checkpoint.revision,fingerprint:s.checkpoint.fingerprint,sequence:s.checkpoint.sequence,tasks:s.checkpoint.tasks.map(t=>({id:t.id,state:t.state}))},route:{providerId:s.route.providerId,modelId:s.route.modelId},goal:s.goal,messages,uncertainCallIds:[...s.uncertainCallIds]};
 if(Buffer.byteLength(JSON.stringify(output))>6000000)throw Error("Continuity size limit");return output;
}
export function assessContinuity(input:ContinuitySnapshot,current:{workspaceId:string;missionId:string;revision:string;fingerprint:string}){
 const s=snapshotContinuity(input);
 if(s.checkpoint.missionId!==current.missionId)return {status:"review_required" as const,reason:"mission_changed"};
 const result=assessResume(s.checkpoint,current);
 if(result.status!=="eligible")return {status:"review_required" as const,reason:result.reason};
 if(s.uncertainCallIds.length)return {status:"review_required" as const,reason:"uncertain_tool_calls"};
 return {status:"eligible" as const,pending:result.pending,snapshot:s};
}
