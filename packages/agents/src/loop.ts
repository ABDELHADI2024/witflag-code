import type {ToolSession,ToolCall,ToolResult} from "../../native-tools/src/tool-calling.ts";
import type {Tool} from "../../extensions/src/index.ts";
export type Turn={kind:"final";text:string}|{kind:"tool";call:ToolCall};
export interface LoopHost{
 authorizeTurn(turn:number):Promise<boolean>;
 next(input:{goal:string;catalog:Tool[];history:readonly ToolResult[]},signal:AbortSignal):Promise<Turn>;
 checkpoint(input:{turn:number;phase:"before_tool"|"after_tool";callId:string;status?:ToolResult["status"]}):Promise<void>;
}
export async function runAgentLoop(goal:string,session:ToolSession,host:LoopHost,signal:AbortSignal){
 if(typeof goal!=="string"||!goal.trim()||Buffer.byteLength(goal)>32768)throw Error("Invalid goal");
 const history:ToolResult[]=[];let bytes=0;
 for(let turn=1;turn<=17;turn++){
  signal.throwIfAborted();if(!await host.authorizeTurn(turn))throw Error("Turn denied");signal.throwIfAborted();
  const next=structuredClone(await host.next({goal,catalog:session.catalog(),history:structuredClone(history)},signal));signal.throwIfAborted();
  if(next.kind==="final"){if(typeof next.text!=="string"||!next.text.trim()||Buffer.byteLength(next.text)>65536)throw Error("Invalid final response");return {status:"draft" as const,text:next.text,toolCalls:history.length};}
  if(next.kind!=="tool"||turn===17||!next.call||typeof next.call.id!=="string"||!/^[a-zA-Z0-9_-]{1,128}$/.test(next.call.id))throw Error("Invalid or exhausted agent turn");
  await host.checkpoint({turn,phase:"before_tool",callId:next.call.id});signal.throwIfAborted();
  const result=await session.call(next.call,signal);
  await host.checkpoint({turn,phase:"after_tool",callId:next.call.id,status:result.status});signal.throwIfAborted();
  if(result.status==="failed")return {status:"review_required" as const,toolCalls:history.length+1};
  bytes+=Buffer.byteLength(result.content);if(bytes>262144)throw Error("Agent history limit");
  history.push(result);
 }
 throw Error("Agent turn limit");
}
