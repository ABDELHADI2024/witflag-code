import {test} from "node:test";import assert from "node:assert/strict";import {allowedUrl,allowedActor} from "../src/index.ts";import type {Policy} from "../../policy/src/index.ts";
const policy:Policy={capabilities:["browser.navigate","network.request"],allowedOrigins:["http://127.0.0.1:8080"]};
test("exact origin",()=>{assert.equal(allowedUrl("http://127.0.0.1:8080/test",policy),true);assert.equal(allowedUrl("http://127.0.0.1:8081/test",policy),false);});
test("deny file and credentials",()=>{assert.equal(allowedUrl("file:///secret",policy),false);assert.equal(allowedUrl("http://user:pass@127.0.0.1:8080/",policy),false);});
test("network capability required",()=>assert.equal(allowedUrl("http://127.0.0.1:8080/",{...policy,capabilities:["browser.navigate"]}),false));
test("manual mode excludes agents",()=>assert.equal(allowedActor("manual","agent"),false));
