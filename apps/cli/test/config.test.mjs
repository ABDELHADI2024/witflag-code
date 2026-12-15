import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadConfig,validateConfig,saveModel} from '../src/config.mjs';
test('configuration precedence and missing files',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-config-'));
 try{
 const home=join(root,'home'),workspace=join(root,'project');
 await mkdir(join(home,'.witflag'),{recursive:true});await mkdir(workspace);
 assert.deepEqual(await loadConfig({home,workspace}),{});
 await writeFile(join(home,'.witflag','config.json'),JSON.stringify({provider:'openai',model:'global'}));
 await writeFile(join(workspace,'.witflag.json'),JSON.stringify({model:'local'}));
 assert.deepEqual(await loadConfig({home,workspace}),{provider:'openai',model:'local'});
 assert.deepEqual(await loadConfig({home,workspace,overrides:{provider:'gemini',model:'explicit'}}),{provider:'gemini',model:'explicit'});
 assert.deepEqual(await loadConfig({home,workspace,overrides:{provider:'openai'}}),{provider:'openai',model:'local'});
 assert.deepEqual(await loadConfig({home,workspace,overrides:{provider:'gemini'}}),{provider:'gemini'});
 await writeFile(join(workspace,'.witflag.json'),JSON.stringify({provider:'anthropic'}));
 assert.deepEqual(await loadConfig({home,workspace}),{provider:'anthropic'});
 assert.deepEqual(await loadConfig({home,workspace,overrides:{provider:'openai'}}),{provider:'openai'});
 await writeFile(join(workspace,'.witflag.json'),JSON.stringify({apiKey:'secret'}));
 await assert.rejects(loadConfig({home,workspace}),/Unsupported/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('configuration rejects permission grants and invalid model values',()=>{
 for(const value of [{allowWrite:true},{provider:'unknown'},{model:'bad model'},[],null,JSON.parse('{"__proto__":{}}')])assert.throws(()=>validateConfig(value));
});

test('explicit model preference persists and replaces previous selection',async()=>{
 const home=await mkdtemp(join(tmpdir(),'witflag-save-'));
 try{
 await saveModel('openrouter','vendor/model',{home});
 assert.deepEqual(await loadConfig({home}),{provider:'openrouter',model:'vendor/model'});
 await saveModel('ollama','qwen2.5-coder',{home});
 assert.deepEqual(await loadConfig({home}),{provider:'ollama',model:'qwen2.5-coder'});
 await assert.rejects(saveModel('unknown','probe',{home}),/Unsupported/);
 assert.deepEqual(await loadConfig({home}),{provider:'ollama',model:'qwen2.5-coder'});
 }finally{await rm(home,{recursive:true,force:true});}
});
