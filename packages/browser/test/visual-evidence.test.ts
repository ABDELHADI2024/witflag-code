import {test} from "node:test";
import assert from "node:assert/strict";
import {visualEvidence,compareVisualBytes} from "../src/visual-evidence.ts";
const s={scope:{workspaceId:"w",missionId:"m",sessionId:"s"},tabId:"t",revision:"r",generation:1,width:1280,height:800};
// Synthetic header only: deliberately not a decodable PNG.
function header(){const b=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(13,8);b.write("IHDR",12);b.writeUInt32BE(1280,16);b.writeUInt32BE(800,20);return b;}
test("capture metadata excludes image bytes and transmission",()=>{const r=visualEvidence(s,header());assert.equal(r.bytes,33);assert.equal(r.transmitted,false);assert.equal(r.sha256.length,64);assert.equal(Object.hasOwn(r,"png"),false);});
test("rejects wrong header dimensions and size",()=>{assert.throws(()=>visualEvidence({...s,width:1},header()));assert.throws(()=>visualEvidence(s,Buffer.alloc(33)));assert.throws(()=>visualEvidence(s,Buffer.alloc(8388609)));});
test("byte comparison never asserts visual equivalence",()=>{const a=visualEvidence(s,header()),b=header();b[24]=1;assert.deepEqual(compareVisualBytes(a,a),{identicalBytes:true,visualVerdict:"NOT_RUN"});assert.equal(compareVisualBytes(a,visualEvidence({...s,revision:"r2"},b)).identicalBytes,false);});
test("rejects cross-scope comparison",()=>{const a=visualEvidence(s,header());assert.throws(()=>compareVisualBytes(a,visualEvidence({...s,scope:{...s.scope,workspaceId:"other"}},header())));});
