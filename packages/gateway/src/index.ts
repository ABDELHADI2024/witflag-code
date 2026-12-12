import {randomUUID} from "node:crypto";
import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy,PolicyRequest} from "../../policy/src/index.ts";
export interface Action {actor:string;toolId:string;request:Omit<PolicyRequest,"approvalGranted">;costMicros:number}
export interface Audit {id:string;actor:string;toolId:string;status:"denied"|"started"|"returned"|"failed";costMicros:number}
export interface GatewayOptions {policy:Policy;budgetMicros:number;approve:(action:Action)=>Promise<boolean>;audit:(event:Audit)=>Promise<void>}
export class Gateway{
 private options:GatewayOptions;private policy:Policy;private remaining:number;
 constructor(options:GatewayOptions){
  if(!Number.isSafeInteger(options.budgetMicros)||options.budgetMicros<0)throw Error("Invalid budget");
  this.options={...options};this.policy=structuredClone(options.policy);this.remaining=options.budgetMicros;
 }
 get remainingMicros(){return this.remaining;}
 async execute<T>(input:Action,run:(action:Action,signal:AbortSignal)=>Promise<T>,signal:AbortSignal):Promise<T>{
  const a=structuredClone(input);const id=randomUUID();
  if(!a.actor.trim()||!a.toolId.trim()||!Number.isSafeInteger(a.costMicros)||a.costMicros<0)throw Error("Invalid action");
  const record=(status:Audit["status"])=>this.options.audit({id,actor:a.actor,toolId:a.toolId,status,costMicros:a.costMicros});
  signal.throwIfAborted();
  const approved=await this.options.approve(structuredClone(a));
  signal.throwIfAborted();
  const decision=evaluatePolicy({...a.request,approvalGranted:approved},this.policy);
  const spend=a.costMicros>0?evaluatePolicy({capability:"spending.incur",amountUsd:a.costMicros/1000000,approvalGranted:approved},this.policy):{allowed:true};
  if(!approved||!decision.allowed||!spend.allowed||a.costMicros>this.remaining){await record("denied");throw Error("Action denied");}
  this.remaining-=a.costMicros;
  await record("started");
  try{signal.throwIfAborted();const result=await run(structuredClone(a),signal);await record("returned");return result;}catch(e){await record("failed");throw e;}
 }
}
