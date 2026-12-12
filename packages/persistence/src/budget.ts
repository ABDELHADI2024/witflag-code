import {DatabaseSync} from "node:sqlite";
import {configureDatabase} from "./sqlite.ts";
import {ensureSchema} from "./migrate.ts";
export interface Reservation{missionId:string;agentId:string;taskId:string;requestId:string;costMicros:number;tokens:number}
export interface Settlement{missionId:string;requestId:string;actualCostMicros:number;actualTokens:number}
const id=(v:string)=>typeof v=="string"&&/^[a-zA-Z0-9_.-]{1,128}$/.test(v);
const amount=(v:number)=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000000;
/**
 * Durable budget ledger.
 *
 * Semantics (CTO note): the ledger enforces a hard stop on further reservations
 * once the recorded balance is exhausted, and records actual usage after the
 * fact. It does NOT guarantee that a provider bills exactly the recorded
 * amounts: provider-side metering is outside our control, so recorded totals
 * are an accounting of observed usage, not a billing guarantee.
 */
export class BudgetLedger{
 private readonly db:DatabaseSync;
 constructor(trustedPath:string){
  this.db=new DatabaseSync(trustedPath);
  try{configureDatabase(this.db);ensureSchema(this.db,"budget_v1",1,"CREATE TABLE IF NOT EXISTS budget_v1(mission TEXT PRIMARY KEY, cost INTEGER NOT NULL, tokens INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS reservations_v1(mission TEXT NOT NULL, request TEXT NOT NULL, agent TEXT NOT NULL, task TEXT NOT NULL, cost INTEGER NOT NULL, tokens INTEGER NOT NULL, PRIMARY KEY(mission,request)); CREATE TABLE IF NOT EXISTS settlements_v1(mission TEXT NOT NULL, request TEXT NOT NULL, PRIMARY KEY(mission,request));");}catch(error){this.db.close();throw error;}
 }
 initialize(missionId:string,costMicros:number,tokens:number){
  if(!id(missionId)||!amount(costMicros)||!amount(tokens))throw Error("Invalid budget");
  this.db.prepare("INSERT INTO budget_v1 VALUES(?,?,?)").run(missionId,costMicros,tokens);
 }
 reserve(input:Reservation){
  const a=structuredClone(input);
  if(![a.missionId,a.agentId,a.taskId,a.requestId].every(id)||!amount(a.costMicros)||!amount(a.tokens)||a.tokens===0)throw Error("Invalid reservation");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const result=this.db.prepare("UPDATE budget_v1 SET cost=cost-?,tokens=tokens-? WHERE mission=? AND cost>=? AND tokens>=?").run(a.costMicros,a.tokens,a.missionId,a.costMicros,a.tokens);
   if(result.changes!==1)throw Error("Budget exhausted or missing");
   this.db.prepare("INSERT INTO reservations_v1 VALUES(?,?,?,?,?,?)").run(a.missionId,a.requestId,a.agentId,a.taskId,a.costMicros,a.tokens);
   this.db.exec("COMMIT");
  }catch(e){this.db.exec("ROLLBACK");throw e;}
 }
 /**
  * Replace a reservation estimate with actual observed usage and refund the
  * difference to the mission budget. Refuses if actual usage exceeded the
  * reservation (conservative accounting).
  */
 settle(input:Settlement){
  const a=structuredClone(input);
  if(!id(a.missionId)||!id(a.requestId)||!amount(a.actualCostMicros)||!amount(a.actualTokens)||a.actualTokens===0)throw Error("Invalid settlement");
  this.db.exec("BEGIN IMMEDIATE");
  try{
   const row=this.db.prepare("SELECT cost,tokens FROM reservations_v1 WHERE mission=? AND request=?").get(a.missionId,a.requestId);
   if(!row)throw Error("Unknown reservation");
   const refundCost=Number(row.cost)-a.actualCostMicros,refundTokens=Number(row.tokens)-a.actualTokens;
   if(refundCost<0||refundTokens<0)throw Error("Actual usage exceeds reservation");
   this.db.prepare("INSERT INTO settlements_v1(mission,request) VALUES(?,?)").run(a.missionId,a.requestId);
   this.db.prepare("UPDATE budget_v1 SET cost=cost+?,tokens=tokens+? WHERE mission=?").run(refundCost,refundTokens,a.missionId);
   this.db.prepare("UPDATE reservations_v1 SET cost=?,tokens=? WHERE mission=? AND request=?").run(a.actualCostMicros,a.actualTokens,a.missionId,a.requestId);
   this.db.exec("COMMIT");
  }catch(e){this.db.exec("ROLLBACK");throw e;}
 }
 remaining(missionId:string){if(!id(missionId))throw Error("Invalid mission");const row=this.db.prepare("SELECT cost,tokens FROM budget_v1 WHERE mission=?").get(missionId);return row?{costMicros:Number(row.cost),tokens:Number(row.tokens)}:undefined;}
 totals(missionId:string){if(!id(missionId))throw Error("Invalid mission");return this.db.prepare("SELECT agent,task,SUM(cost) AS costMicros,SUM(tokens) AS tokens FROM reservations_v1 WHERE mission=? GROUP BY agent,task ORDER BY agent,task").all(missionId).map(row=>({agent:row.agent,task:row.task,costMicros:Number(row.costMicros),tokens:Number(row.tokens)}));}
 close(){this.db.close();}
}
