import {test} from "node:test";import assert from "node:assert/strict";import {parseReferences,collectContext} from "../src/index.ts";import type {ContextHost} from "../src/index.ts";
const refs=parseReferences("@file:readme $nextjs #note @file:readme");
const host:ContextHost={lookup:async ref=>({...ref,label:ref.id,revision:"r"}),authorize:async()=>true,read:async()=>"text"};
const signal=new AbortController().signal;
test("deduplicate and never execute terminal syntax",()=>{assert.equal(refs.length,3);assert.deepEqual(parseReferences("! npm install"),[]);});
test("collect approved context",async()=>assert.equal((await collectContext(refs,"r","provider",host,signal)).length,3));
test("deny before read",async()=>{let read=false;await assert.rejects(collectContext(refs,"r","provider",{...host,authorize:async()=>false,read:async()=>{read=true;return "";}},signal));assert.equal(read,false);});
test("reject stale revision",async()=>assert.rejects(collectContext(refs,"other","provider",host,signal)));
test("byte limit",async()=>assert.rejects(collectContext(refs,"r","provider",host,signal,2)));
