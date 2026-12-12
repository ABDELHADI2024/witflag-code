import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {inspectGit} from '../src/git.mjs';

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
  const diff=await inspectGit(root,git,{action:'diff'});
  assert.match(diff.diff,/-original/);
  assert.match(diff.diff,/\+modified/);
  const log=await inspectGit(root,git,{action:'log'});
  assert.match(log.history,/Initial fixture/);
  assert.equal(run(['status','--porcelain']),before);
  await assert.rejects(inspectGit(root,git,{action:'reset'}),/Unsupported Git inspection/);
 }finally{await rm(root,{recursive:true,force:true});}
});
