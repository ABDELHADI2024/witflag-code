import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {MissionStore} from '../../../packages/persistence/src/mission-store.ts';
import {openMissionStore,cancelMission} from '../src/mission.mjs';
import {openAudit} from '../src/audit.mjs';
const bin=fileURLToPath(new URL('../bin/witflag.mjs',import.meta.url));
const run=(...args)=>spawnSync(process.execPath,[bin,...args],{encoding:'utf8'});
const plan=(missionId,tasks)=>({projectId:'demo',missionId,revision:1,goal:'Ship it',tasks});
const seed=(store,ws)=>store.savePlan(ws,plan('m1',[{id:'t1',state:'pending'},{id:'t2',state:'running'},{id:'t3',state:'succeeded'}]));

test('mission list exposes metadata only and cancel transitions pending work atomically',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-mission-')),dbPath=join(root,'missions.db'),ws='workspace-a';
 try{
  const store=new MissionStore(dbPath);seed(store,ws);
  assert.deepEqual(store.list(ws).map(({mission,state})=>({mission,state})),[{mission:'m1',state:'planned'}]);
  assert.equal('plan' in store.list(ws)[0],false);
  assert.equal('tasks' in store.list(ws)[0],false);
  const after=cancelMission(store,ws,'m1');
  assert.equal(after.state,'cancelled');
  assert.deepEqual(after.tasks.map(t=>t.state),['cancelled','cancelled','succeeded']);
  assert.throws(()=>cancelMission(store,ws,'m1'),/already finished/);
  assert.throws(()=>cancelMission(store,ws,'missing'),/Unknown mission/);
  assert.equal(store.load(ws,'m1').state,'cancelled');
  store.close();
 }finally{await rm(root,{recursive:true,force:true});}
});

test('mission CLI list/show/latest/cancel through the real bin entry point',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-mission-cli-')),dbPath=join(root,'missions.db'),ws=join(root,'ws');
 try{
  let store=openMissionStore(dbPath);seed(store,ws);store.close();store=undefined;
  const listed=run('mission','list','--workspace',ws,'--mission-db',dbPath);
  assert.equal(listed.status,0,listed.stderr);
  assert.deepEqual(JSON.parse(listed.stdout).map(({mission,state})=>({mission,state})),[{mission:'m1',state:'planned'}]);
  const shown=run('mission','show','m1','--workspace',ws,'--mission-db',dbPath);
  assert.equal(shown.status,0,shown.stderr);assert.equal(JSON.parse(shown.stdout).missionId,'m1');
  const latest=run('mission','latest','--workspace',ws,'--mission-db',dbPath);
  assert.equal(latest.status,0,latest.stderr);assert.equal(JSON.parse(latest.stdout).missionId,'m1');
  const unknown=run('mission','show','nope','--workspace',ws,'--mission-db',dbPath);
  assert.notEqual(unknown.status,0);assert.match(unknown.stderr,/Unknown mission/);
  store=openMissionStore(dbPath);assert.equal(store.load(ws,'m1').state,'planned');store.close();store=undefined;
  const cancelled=run('mission','cancel','m1','--workspace',ws,'--mission-db',dbPath,'--allow-write');
  assert.equal(cancelled.status,0,cancelled.stderr);assert.equal(JSON.parse(cancelled.stdout).state,'cancelled');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('mission CLI: empty workspace, refused cancel without --allow-write is audited and changes nothing',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-mission-refuse-')),dbPath=join(root,'missions.db'),ws=join(root,'ws'),auditDb=join(root,'audit.db');
 try{
  let store=openMissionStore(dbPath);seed(store,ws);store.close();store=undefined;
  const noLatest=run('mission','latest','--workspace',join(root,'elsewhere'),'--mission-db',dbPath);
  assert.notEqual(noLatest.status,0);assert.match(noLatest.stderr,/No mission found/);
  const refused=run('mission','cancel','m1','--workspace',ws,'--mission-db',dbPath,'--audit-db',auditDb);
  assert.notEqual(refused.status,0);assert.match(refused.stderr,/allow-write/);
  const ledger=openAudit(auditDb);try{assert.deepEqual(ledger.list().map(r=>({tool:r.tool,status:r.status})),[{tool:'native.mission.cancel',status:'denied'}]);}finally{ledger.close();}
  store=openMissionStore(dbPath);assert.equal(store.load(ws,'m1').state,'planned');store.close();store=undefined;
  const garbage=join(root,'garbage.db');await writeFile(garbage,'not a database');
  const bad=run('mission','list','--workspace',ws,'--mission-db',garbage);
  assert.notEqual(bad.status,0);assert.match(bad.stderr,/Invalid mission database/);assert.ok(!bad.stderr.includes('file is not a database'));
 }finally{await rm(root,{recursive:true,force:true});}
});
