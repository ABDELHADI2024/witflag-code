import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
export function openQuota(path){
 const db=new DatabaseSync(path);
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS cli_quota(id TEXT PRIMARY KEY,start INTEGER NOT NULL,end INTEGER NOT NULL,remaining INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS cli_quota_reservation(id TEXT PRIMARY KEY,scope TEXT NOT NULL,tokens INTEGER NOT NULL,settled INTEGER NOT NULL DEFAULT 0)');
 const amount=n=>Number.isSafeInteger(n)&&n>0;
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 return {
 initialize(id,start,end,tokens){if(!/^[a-zA-Z0-9_.-]{1,128}$/.test(id)||!amount(start)||!amount(end)||end<=start||!amount(tokens))throw Error('Invalid quota');db.prepare('INSERT INTO cli_quota VALUES(?,?,?,?)').run(id,start,end,tokens);},
 reserve(scope,tokens){if(!amount(tokens))throw Error('Invalid reservation');return tx(()=>{const now=Date.now();if(db.prepare('UPDATE cli_quota SET remaining=remaining-? WHERE id=? AND start<=? AND end>? AND remaining>=?').run(tokens,scope,now,now,tokens).changes!==1)throw Error('Quota unavailable or exhausted');const id=randomUUID();db.prepare('INSERT INTO cli_quota_reservation VALUES(?,?,?,0)').run(id,scope,tokens);return id;});},
 settle(id,actual){if(!Number.isSafeInteger(actual)||actual<0)throw Error('Invalid usage');return tx(()=>{const r=db.prepare('SELECT * FROM cli_quota_reservation WHERE id=? AND settled=0').get(id);if(!r)throw Error('Unknown or settled reservation');db.prepare('UPDATE cli_quota SET remaining=remaining+? WHERE id=?').run(r.tokens-actual,r.scope);db.prepare('UPDATE cli_quota_reservation SET settled=1 WHERE id=?').run(id);return {overrun:actual>r.tokens};});},
 status(id){return db.prepare('SELECT * FROM cli_quota WHERE id=?').get(id);},
  close(){db.close();}
 };
}
// Reserve -> run -> settle. If the provider call throws, the reservation is
// released (settle with 0 actual usage) and the original error propagates:
// a failed request must not permanently drain the quota. If the call returns
// without usage information, the reservation is retained (fail-closed: usage
// cannot be accounted) and an error is thrown, preserving prior behaviour.
export async function runWithReservation(quota,scope,tokens,run){
 const id=quota.reserve(scope,tokens);
 let usage;
 try{usage=await run();}catch(e){try{quota.settle(id,0);}catch{}throw e;}
 if(!usage)throw Error('Missing usage; reservation retained');
 const settlement=quota.settle(id,usage.inputTokens+usage.outputTokens);
 if(settlement.overrun)throw Error('Quota reservation exceeded');
 return usage;
}
