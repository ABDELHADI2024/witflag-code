import {test} from "node:test";
import assert from "node:assert/strict";
import {MetricsRegistry, StructuredLogger, Tracer, AlertManager} from "../src/index.ts";

test("metrics inc/set/sum/snapshot",()=>{
  const m=new MetricsRegistry();
  m.inc("req");m.inc("req");m.set("temp",42);
  assert.equal(m.sum("req"),2);
  assert.equal(m.snapshot("temp")[0].value,42);
});

test("structured logger filters by level and carries traceId",()=>{
  const l=new StructuredLogger();
  l.setTraceId("t-1");
  l.log("info","hello",{a:1});l.log("error","bad");
  assert.equal(l.entriesFor("error").length,1);
  assert.equal(l.all()[0].traceId,"t-1");
});

test("tracer start/end and trace query",()=>{
  const t=new Tracer();
  const s=t.start("tr-1","op");
  t.end(s);
  assert.equal(t.trace("tr-1").length,1);
  assert.equal(t.trace("tr-1")[0].status,"ok");
});

test("alert manager fires on threshold",()=>{
  const m=new MetricsRegistry();const a=new AlertManager();
  a.addRule({name:"high-err",metric:"errors",op:">",threshold:3,severity:"critical"});
  m.inc("errors");m.inc("errors");m.inc("errors");m.inc("errors");
  const alerts=a.evaluate(m);
  assert.ok(alerts.some(x=>x.rule==="high-err"&&x.severity==="critical"));
});
