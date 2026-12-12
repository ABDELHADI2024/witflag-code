import {test} from "node:test";
import assert from "node:assert/strict";
import {browserRequestAllowed} from "../src/network-guard.ts";
import type {Policy} from "../../policy/src/index.ts";
const p:Policy={capabilities:["browser.navigate","network.request"],allowedOrigins:["https://example.test"]};
test("allows explicitly scoped GET and HEAD",()=>{for(const m of ["GET","HEAD"])assert.equal(browserRequestAllowed("https://example.test/a",m,p,false),true);});
test("denies other origins and embedded credentials",()=>{for(const u of ["https://other.test","https://example.test:444","https://u:p@example.test","file:///tmp/test"])assert.equal(browserRequestAllowed(u,"GET",p,false),false);});
test("denies mutation methods and observed redirect hops",()=>{assert.equal(browserRequestAllowed("https://example.test","POST",p,false),false);assert.equal(browserRequestAllowed("https://example.test","GET",p,true),false);});
test("denies missing capability and required approval",()=>{assert.equal(browserRequestAllowed("https://example.test","GET",{...p,capabilities:["network.request"]},false),false);assert.equal(browserRequestAllowed("https://example.test","GET",{...p,approvalRequired:["network.request"]},false),false);});
