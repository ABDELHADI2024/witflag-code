import {test} from "node:test";
import assert from "node:assert/strict";
import {BrowserRegistry} from "../src/session-registry.ts";
import {domSnapshot} from "../src/dom-snapshot.ts";
import {previewBrowser} from "../src/preview-integration.ts";
import type {Policy} from "../../policy/src/index.ts";
const scope={workspaceId:"w",missionId:"m",sessionId:"s"};
const candidates=[{role:"button" as const,label:"Synthetic",visible:true,enabled:true}];
const policy:Policy={capabilities:["browser.navigate","network.request","browser.interact"],allowedOrigins:["https://example.test"]};
function fixture(){const registry=new BrowserRegistry("w","m");registry.create(scope);registry.transition(scope,"ready");registry.openTab(scope,"t");registry.mode(scope,"assisted");const request={url:"https://example.test",method:"GET",redirected:false,actor:"agent" as const,intent:{ref:"e1",kind:"click" as const,sha256:domSnapshot(scope,"t",1,candidates).sha256}};return {registry,request};}
test("integrated preview never executes",()=>{const {registry,request}=fixture();const result=previewBrowser(registry,scope,candidates,1,request,policy,()=>true);assert.equal(result.live,false);assert.equal(result.proposal.executed,false);});
test("denied network never reaches approval",()=>{const {registry,request}=fixture();let calls=0;assert.throws(()=>previewBrowser(registry,scope,candidates,1,{...request,url:"https://other.test"},policy,()=>{calls++;return true;}));assert.equal(calls,0);});
test("autonomous and stale observations denied",()=>{const {registry,request}=fixture();assert.throws(()=>previewBrowser(registry,scope,candidates,2,request,policy,()=>true));registry.mode(scope,"autonomous");assert.throws(()=>previewBrowser(registry,scope,candidates,1,request,policy,()=>true));});
test("session change during approval invalidates preview",()=>{const {registry,request}=fixture();assert.throws(()=>previewBrowser(registry,scope,candidates,1,request,policy,()=>{registry.transition(scope,"paused");return true;}));});

test("pause and resume during approval invalidates preview",()=>{const {registry,request}=fixture();assert.throws(()=>previewBrowser(registry,scope,candidates,1,request,policy,()=>{registry.transition(scope,"paused");registry.transition(scope,"ready");return true;}),/Session changed/);});
test("additional interaction policy approval fails closed",()=>{const {registry,request}=fixture();let calls=0;assert.throws(()=>previewBrowser(registry,scope,candidates,1,request,{...policy,approvalRequired:["browser.interact"]},()=>{calls++;return true;}),/Policy denied/);assert.equal(calls,0);});
