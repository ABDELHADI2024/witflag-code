import {test} from "node:test";
import assert from "node:assert/strict";
import {validateManifest, signManifest, PluginRegistry} from "../src/index.ts";
import type {Plugin, PluginManifest} from "../src/index.ts";

const manifest: PluginManifest = { id: "my-plugin", name: "My Plugin", version: "1.0.0", permissions: ["fs.read", "ui"], entry: "./main.js" };

test("validateManifest accepts valid and rejects invalid",()=>{
  assert.deepEqual(validateManifest(manifest),[]);
  assert.ok(validateManifest({...manifest,id:"Bad Id"}).length>0);
  assert.ok(validateManifest({...manifest,version:"1.0"}).length>0);
  assert.ok(validateManifest({...manifest,permissions:["bogus"]}).length>0);
});

test("signManifest is deterministic",()=>{
  assert.equal(signManifest(manifest),signManifest(manifest));
});

test("plugin registry register/activate permission gating",async()=>{
  const reg=new PluginRegistry();
  let activated=false;
  const plugin: Plugin={manifest,activate:()=>{activated=true;}};
  const sig=reg.register(plugin);
  assert.equal(reg.signatureOf("my-plugin"),sig);
  await reg.activate("my-plugin",{logger:{info(){},error(){}},permissions:["fs.read","ui"]});
  assert.equal(activated,true);
  assert.ok(reg.isActive("my-plugin"));
  // missing permission
  const p2: Plugin={manifest:{...manifest,id:"p2"},activate:()=>{}};
  reg.register(p2);
  await assert.rejects(reg.activate("p2",{logger:{info(){},error(){}},permissions:[]}),/Permission denied/);
  await reg.deactivate("my-plugin");
  assert.equal(reg.isActive("my-plugin"),false);
});
