import {test} from "node:test";
import assert from "node:assert/strict";
import {browserScope,browserTransition,canRequestBrowserAction} from "../src/session-contract.ts";
test("canonical detached scope",()=>{const s={workspaceId:"w",missionId:"m",sessionId:"s"};const c=browserScope(s);s.sessionId="other";assert.equal(c.sessionId,"s");assert.throws(()=>browserScope({...s,sessionId:"../x"}));});
test("session lifecycle permits pause resume and terminal close",()=>{assert.equal(browserTransition("created","ready"),"ready");assert.equal(browserTransition("ready","paused"),"paused");assert.equal(browserTransition("paused","ready"),"ready");assert.equal(browserTransition("ready","closed"),"closed");assert.throws(()=>browserTransition("closed","ready"));});
test("manual mode excludes agents",()=>{assert.equal(canRequestBrowserAction("ready","manual","agent",true),false);assert.equal(canRequestBrowserAction("ready","manual","human",true),true);});
test("all modes require ready state and approval",()=>{assert.equal(canRequestBrowserAction("ready","autonomous","agent",false),false);assert.equal(canRequestBrowserAction("paused","assisted","human",true),false);assert.equal(canRequestBrowserAction("ready","assisted","agent",true),true);});
