import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,readFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {inspectGit,commitGit,gitCheckpoint,restoreCheckpointFile} from '../src/git.mjs';

test('Git inspection reads real repository and refuses nested workspace',async()=>{
 const candidates=execFileSync(process.platform==='win32'?'where.exe':'which',['git'],{encoding:'utf8'}).trim().split(/\r?\n/);
 const git=candidates.find(p=>isAbsolute(p)&&!/\.(cmd|bat)$/i.test(p));
 assert.ok(git,'Git executable required');
 const root=await mkdtemp(join(tmpdir(),'witflag-git-'));
 try{
  execFileSync(git,['init','-b','main'],{cwd:root,stdio:'ignore'});
  await writeFile(join(root,'sample.txt'),'fixture');
  const result=await inspectGit(root,git);
  assert.ok(result.entries.some(e=>e.includes('main')));
  assert.ok(result.entries.includes('?? sample.txt'));
  const nested=join(root,'nested');await mkdir(nested);
  await assert.rejects(inspectGit(nested,git),/Git root must match workspace/);
  await assert.rejects(inspectGit(root,'git'),/Absolute Git executable required/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('Git diff and history inspect actual commits without modifying files',async()=>{
 const git=execFileSync(process.platform==='win32'?'where.exe':'which',['git'],{encoding:'utf8'}).trim().split(/\r?\n/).find(p=>isAbsolute(p)&&!/\.(cmd|bat)$/i.test(p));
 assert.ok(git);
 const root=await mkdtemp(join(tmpdir(),'witflag-git-history-'));
 const run=args=>execFileSync(git,args,{cwd:root,encoding:'utf8'});
 try{
  run(['init','-b','main']);
  await writeFile(join(root,'sample.txt'),'original\n');
  run(['add','sample.txt']);
  run(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-m','Initial fixture']);
  await writeFile(join(root,'sample.txt'),'modified\n');
  const before=run(['status','--porcelain']);
  const checkpoint=await gitCheckpoint(root,git);
  assert.equal(checkpoint.clean,false);
  assert.equal(checkpoint.head,run(['rev-parse','HEAD']).trim());
  assert.ok(checkpoint.entries.includes(' M sample.txt'));
  const diff=await inspectGit(root,git,{action:'diff'});
  assert.match(diff.diff,/-original/);
  assert.match(diff.diff,/\+modified/);
  const log=await inspectGit(root,git,{action:'log'});
  assert.match(log.history,/Initial fixture/);
  assert.equal(run(['status','--porcelain']),before);
  await assert.rejects(inspectGit(root,git,{action:'reset'}),/Unsupported Git inspection/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('Controlled commit requires approval and rejects changed staging',async()=>{
 const git=execFileSync(process.platform==='win32'?'where.exe':'which',['git'],{encoding:'utf8'}).trim().split(/\r?\n/).find(p=>isAbsolute(p)&&!/\.(cmd|bat)$/i.test(p));
 assert.ok(git);
 const root=await mkdtemp(join(tmpdir(),'witflag-commit-'));
 const run=args=>execFileSync(git,args,{cwd:root,encoding:'utf8'}).trim();
 try{
  run(['init','-b','main']);run(['config','user.name','Fixture']);run(['config','user.email','fixture@example.invalid']);
  await writeFile(join(root,'sample.txt'),'original\n');run(['add','sample.txt']);run(['-c','commit.gpgsign=false','commit','-m','Initial']);
  const head=run(['rev-parse','HEAD']);
  await writeFile(join(root,'sample.txt'),'second\n');run(['add','sample.txt']);
  await assert.rejects(commitGit(root,git,{message:'Denied',approve:async()=>false}),/Commit denied/);
  assert.equal(run(['rev-parse','HEAD']),head);
  await assert.rejects(commitGit(root,git,{message:'Changed',approve:async()=>{await writeFile(join(root,'sample.txt'),'third\n');run(['add','sample.txt']);return true;}}),/Staged changes or HEAD changed/);
  assert.equal(run(['rev-parse','HEAD']),head);
  const result=await commitGit(root,git,{message:'Approved',approve:async p=>{assert.deepEqual(p.paths,['sample.txt']);assert.match(p.diff,/\+third/);return true;}});
  assert.equal(result.head,run(['rev-parse','HEAD']));assert.notEqual(result.head,head);
  assert.equal(run(['log','-1','--format=%s']),'Approved');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('Checkpoint restore preserves unrelated files and refuses stale or denied changes',async()=>{
 const {createHash}=await import('node:crypto');
 const git=execFileSync(process.platform==='win32'?'where.exe':'which',['git'],{encoding:'utf8'}).trim().split(/\r?\n/).find(p=>isAbsolute(p)&&!/\.(cmd|bat)$/i.test(p));
 const root=await mkdtemp(join(tmpdir(),'witflag-restore-git-'));
 const run=args=>execFileSync(git,args,{cwd:root,encoding:'utf8'});
 try{
  run(['init','-b','main']);run(['config','core.autocrlf','false']);
  await writeFile(join(root,'sample.txt'),'original\n');
  run(['add','sample.txt']);run(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-m','Initial']);
  const checkpoint=await gitCheckpoint(root,git);assert.equal(checkpoint.clean,true);
  await writeFile(join(root,'sample.txt'),'changed\n');await writeFile(join(root,'other.txt'),'personal');
  const opts={checkpoint,path:'sample.txt',expectedHash:createHash('sha256').update('changed\n').digest('hex')};
  await assert.rejects(restoreCheckpointFile(root,git,{...opts,approve:async()=>false}),/Restore denied/);
  await assert.rejects(restoreCheckpointFile(root,git,{...opts,expectedHash:'0'.repeat(64),approve:async()=>true}),/Restore conflict/);
  assert.equal(await readFile(join(root,'sample.txt'),'utf8'),'changed\n');
  const result=await restoreCheckpointFile(root,git,{...opts,approve:async()=>true});
  assert.equal(result.status,'verified');assert.equal(await readFile(join(root,'sample.txt'),'utf8'),'original\n');
  assert.equal(await readFile(join(root,'other.txt'),'utf8'),'personal');
 }finally{await rm(root,{recursive:true,force:true});}
});
