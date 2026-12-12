import {test} from "node:test";
import assert from "node:assert/strict";
import {CircuitBreaker, Bulkhead, withRetry, Profiler} from "../src/index.ts";

test("circuit breaker opens after threshold and half-opens",async()=>{
  const cb=new CircuitBreaker(2,100);
  await assert.rejects(cb.call(()=>Promise.reject(Error("x"))));
  await assert.rejects(cb.call(()=>Promise.reject(Error("x"))));
  assert.equal(cb.getState(),"open");
  await assert.rejects(cb.call(()=>Promise.resolve(1)),/Circuit open/);
});

test("circuit breaker closes on success in half-open",async()=>{
  const cb=new CircuitBreaker(1,10);
  await assert.rejects(cb.call(()=>Promise.reject(Error("x"))));
  assert.equal(cb.getState(),"open");
  await new Promise(r=>setTimeout(r,15));
  const v=await cb.call(()=>Promise.resolve(42));
  assert.equal(v,42);
  assert.equal(cb.getState(),"closed");
});

test("bulkhead limits concurrency",async()=>{
  const b=new Bulkhead(2);
  let active=0,max=0;
  const task=()=>b.run(async()=>{active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,20));active--;}).catch(()=>{});
  await Promise.all([task(),task(),task()]);
  assert.ok(max<=2);
});

test("withRetry retries then succeeds; profiler measures",async()=>{
  let n=0;
  const v=await withRetry(()=>{n++;return n<3?Promise.reject(Error("x")):Promise.resolve("ok");},3,1);
  assert.equal(v,"ok");
  const p=new Profiler();p.mark("s");const ms=p.measure("op","s");
  assert.ok(ms>=0);
});
