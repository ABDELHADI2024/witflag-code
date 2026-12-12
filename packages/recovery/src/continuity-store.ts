import {DatabaseSync} from "node:sqlite";
import {snapshotContinuity} from "./continuity.ts";
import type {ContinuitySnapshot} from "./continuity.ts";
import {ensureSchema} from "../../persistence/src/migrate.ts";
import {configureDatabase} from "../../persistence/src/sqlite.ts";
export class ContinuityStore{
 private readonly db:DatabaseSync;
 constructor(trustedPath:string){
  this.db=new DatabaseSync(trustedPath);
  try{configureDatabase(this.db);ensureSchema(this.db,"continuity_v1",1,"CREATE TABLE IF NOT EXISTS continuity_v1(workspace TEXT NOT NULL, mission TEXT NOT NULL, seq INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(workspace,mission));");}catch(error){this.db.close();throw error;}
 }
 save(input:ContinuitySnapshot):void{
  const s=snapshotContinuity(input),c=s.checkpoint,payload=JSON.stringify(s);
  const result=this.db.prepare("INSERT INTO continuity_v1(workspace,mission,seq,payload) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM continuity_v1 WHERE workspace=? AND mission=?) OR (?=1 AND (SELECT count(*) FROM continuity_v1)<128) ON CONFLICT(workspace,mission) DO UPDATE SET seq=excluded.seq,payload=excluded.payload WHERE excluded.seq=continuity_v1.seq+1").run(c.workspaceId,c.missionId,c.sequence,payload,c.workspaceId,c.missionId,c.sequence);
  if(result.changes!==1)throw Error("Continuity sequence or capacity rejected");
 }
 load(workspaceId:string,missionId:string):ContinuitySnapshot|undefined{
  const row=this.db.prepare("SELECT seq,payload FROM continuity_v1 WHERE workspace=? AND mission=?").get(workspaceId,missionId);
  if(!row)return undefined;
  if(typeof row.payload!=="string"||Buffer.byteLength(row.payload)>6000000)throw Error("Invalid stored continuity");
  const s=snapshotContinuity(JSON.parse(row.payload));
  if(s.checkpoint.workspaceId!==workspaceId||s.checkpoint.missionId!==missionId||s.checkpoint.sequence!==row.seq)throw Error("Continuity scope mismatch");
  return s;
 }
 close():void{this.db.close();}
}
