import {DatabaseSync} from "node:sqlite";
import {configureDatabase} from "./sqlite.ts";
import {ensureSchema} from "./migrate.ts";
export interface ModelRates{inputMicrosPerMillion:number;outputMicrosPerMillion:number}
export interface UsageRecord{workspaceId:string;sessionId:string;requestId:string;providerId:string;modelId:string;inputTokens:number;outputTokens:number;costMicros:number|null;createdAt:number}
export interface UsageSummary{requests:number;inputTokens:number;outputTokens:number;costMicros:number|null;unpricedRequests:number}
const id=(v:string)=>typeof v==="string"&&/^[A-Za-z0-9_.-]{1,128}$/.test(v);
const safeCount=(v:number)=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
const validRates=(r:ModelRates)=>r&&Number.isSafeInteger(r.inputMicrosPerMillion)&&r.inputMicrosPerMillion>=0&&r.inputMicrosPerMillion<=1000000000000&&Number.isSafeInteger(r.outputMicrosPerMillion)&&r.outputMicrosPerMillion>=0&&r.outputMicrosPerMillion<=1000000000000;
export function calculateCostMicros(inputTokens:number,outputTokens:number,rates:ModelRates):number{
 if(!safeCount(inputTokens)||!safeCount(outputTokens)||!validRates(rates))throw Error("Invalid usage pricing");
 const numerator=BigInt(inputTokens)*BigInt(rates.inputMicrosPerMillion)+BigInt(outputTokens)*BigInt(rates.outputMicrosPerMillion);
 const value=(numerator+999999n)/1000000n;
 if(value>BigInt(Number.MAX_SAFE_INTEGER))throw Error("Usage cost overflow");
 return Number(value);
}
export class UsageLedger{
 private readonly db:DatabaseSync;
 constructor(trustedPath:string){
  this.db=new DatabaseSync(trustedPath);
  try{configureDatabase(this.db);ensureSchema(this.db,"usage_v1",1,"CREATE TABLE IF NOT EXISTS usage_v1(workspace TEXT NOT NULL,session TEXT NOT NULL,request TEXT NOT NULL,provider TEXT NOT NULL,model TEXT NOT NULL,input_tokens INTEGER NOT NULL,output_tokens INTEGER NOT NULL,cost_micros INTEGER,created_at INTEGER NOT NULL,PRIMARY KEY(workspace,request)); CREATE INDEX IF NOT EXISTS usage_v1_session ON usage_v1(workspace,session);");}catch(error){this.db.close();throw error;}
 }
 record(input:UsageRecord):void{
  const r=structuredClone(input);
  if(![r.workspaceId,r.sessionId,r.requestId,r.providerId,r.modelId].every(id)||!safeCount(r.inputTokens)||!safeCount(r.outputTokens)||!(r.costMicros===null||Number.isSafeInteger(r.costMicros)&&r.costMicros>=0&&r.costMicros<=Number.MAX_SAFE_INTEGER)||!Number.isSafeInteger(r.createdAt)||r.createdAt<0)throw Error("Invalid usage record");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const old=this.db.prepare("SELECT session,provider,model,input_tokens,output_tokens,cost_micros,created_at FROM usage_v1 WHERE workspace=? AND request=?").get(r.workspaceId,r.requestId);
   if(old){
    if(old.session!==r.sessionId||old.provider!==r.providerId||old.model!==r.modelId||Number(old.input_tokens)!==r.inputTokens||Number(old.output_tokens)!==r.outputTokens||(old.cost_micros===null?null:Number(old.cost_micros))!==r.costMicros)throw Error("Usage request conflict");
    this.db.exec("COMMIT");return;
   }
   this.db.prepare("INSERT INTO usage_v1 VALUES(?,?,?,?,?,?,?,?,?)").run(r.workspaceId,r.sessionId,r.requestId,r.providerId,r.modelId,r.inputTokens,r.outputTokens,r.costMicros,r.createdAt);
   this.db.exec("COMMIT");
  }catch(error){try{this.db.exec("ROLLBACK");}catch{}throw error;}
 }
 summary(workspaceId:string,sessionId?:string):UsageSummary{
  if(!id(workspaceId)||sessionId!==undefined&&!id(sessionId))throw Error("Invalid usage scope");
  const row=sessionId===undefined
   ?this.db.prepare("SELECT COUNT(*) AS requests,COALESCE(SUM(input_tokens),0) AS input_tokens,COALESCE(SUM(output_tokens),0) AS output_tokens,COALESCE(SUM(cost_micros),0) AS cost_micros,SUM(CASE WHEN cost_micros IS NULL THEN 1 ELSE 0 END) AS unpriced FROM usage_v1 WHERE workspace=?").get(workspaceId)
   :this.db.prepare("SELECT COUNT(*) AS requests,COALESCE(SUM(input_tokens),0) AS input_tokens,COALESCE(SUM(output_tokens),0) AS output_tokens,COALESCE(SUM(cost_micros),0) AS cost_micros,SUM(CASE WHEN cost_micros IS NULL THEN 1 ELSE 0 END) AS unpriced FROM usage_v1 WHERE workspace=? AND session=?").get(workspaceId,sessionId);
  if(!row)throw Error("Usage summary unavailable");
  const unpricedRequests=Number(row.unpriced??0);
  return {requests:Number(row.requests),inputTokens:Number(row.input_tokens),outputTokens:Number(row.output_tokens),costMicros:unpricedRequests?null:Number(row.cost_micros),unpricedRequests};
 }
 close(){this.db.close();}
}
