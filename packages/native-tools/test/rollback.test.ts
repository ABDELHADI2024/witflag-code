import {test} from "node:test";import assert from "node:assert/strict";import {createHash} from "node:crypto";import {EditHistory,diffSummary} from "../src/rollback.ts";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const p={path:"a.ts",before:"a\nb\nc",after:"a\nx\nc",beforeHash:hash("a\nb\nc"),afterHash:hash("a\nx\nc")};
test("changed block summary",()=>assert.deepEqual(diffSummary(p),{startLine:2,removed:["b"],added:["x"]}));
test("reverse only matching current content",()=>{const h=new EditHistory();const id=h.record("w","m",p);assert.equal(h.prepareRollback(id,"w",p.after).after,p.before);assert.throws(()=>h.prepareRollback(id,"w","new"));assert.throws(()=>h.prepareRollback(id,"other",p.after));});
test("checkpoint snapshot isolated",()=>{const h=new EditHistory();const copy={...p};const id=h.record("w","m",copy);copy.before="tampered";assert.equal(h.prepareRollback(id,"w",p.after).after,p.before);});
