import {test} from "node:test";
import assert from "node:assert/strict";
import {ToolRegistry} from "../../extensions/src/index.ts";
import {listPages,registerServer} from "../src/index.ts";

const schema={type:"object",properties:{id:{type:"string"}},required:["id"],additionalProperties:false};
const port=(tools=[{name:"read",inputSchema:schema}])=>({listTools:async()=>tools,callTool:async()=>({ok:true}),close:async()=>{}});

test("allowlisted tools and per-call authorization",async()=>{
 const r=new ToolRegistry();let calls=0;
 const s=await registerServer(r,"demo",{listTools:async()=>["read","write"].map(name=>({name,inputSchema:schema})),callTool:async()=>++calls,close:async()=>{}},new Set(["read"]));
 const signal=new AbortController().signal;
 assert.equal(r.list().length,1);
 await assert.rejects(r.call("mcp.demo.read",{id:"a"},async()=>false,signal));
 await assert.rejects(r.call("mcp.demo.read",{},async()=>true,signal));
 assert.equal(calls,0);
 assert.equal(await r.call("mcp.demo.read",{id:"a"},async()=>true,signal),1);
 await s.disconnect();assert.equal(r.list().length,0);
});

test("rejects invalid server identifiers before discovery",async()=>{
 let discoveries=0;
 await assert.rejects(registerServer(new ToolRegistry(),"../escape",{...port(),listTools:async()=>{discoveries++;return[];}},new Set()));
 assert.equal(discoveries,0);
});

test("rejects duplicate registration without replacing existing tools",async()=>{
 const registry=new ToolRegistry();
 const first=await registerServer(registry,"same",port(),new Set(["read"]));
 await assert.rejects(registerServer(registry,"same",port(),new Set(["read"])),/already registered/);
 assert.equal(registry.list().length,1);
 await first.disconnect();
});

test("rejects concurrent registration for the same server before second discovery",async()=>{
 const registry=new ToolRegistry();let release!:()=>void;let discoveries=0;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 const slow={...port(),listTools:async()=>{discoveries++;await gate;return[{name:"read",inputSchema:schema}];}};
 const first=registerServer(registry,"concurrent",slow,new Set(["read"]));
 await Promise.resolve();
 await assert.rejects(registerServer(registry,"concurrent",{...port(),listTools:async()=>{discoveries++;return[{name:"read",inputSchema:schema}];}},new Set(["read"])),/already registered or registering/);
 assert.equal(discoveries,1);
 release();
 const session=await first;
 assert.equal(registry.list().length,1);
 await session.disconnect();
});

test("closes the remote port when registration fails on an invalid schema",async()=>{
 const registry=new ToolRegistry();let closed=0;
 const broken={...port([{name:"read",inputSchema:{type:"not-a-json-schema"}}]),close:async()=>{closed++;}};
 await assert.rejects(registerServer(registry,"broken",broken,new Set(["read"])));
 assert.equal(closed,1);
 assert.equal(registry.list().length,0);
});

test("disconnect during authorization prevents the remote call",async()=>{
 const registry=new ToolRegistry();let calls=0,release!:()=>void;
 const pending=new Promise<void>(resolve=>{release=resolve;});
 const session=await registerServer(registry,"race",{...port(),callTool:async()=>{calls++;return true;}},new Set(["read"]));
 const attempt=registry.call("mcp.race.read",{id:"x"},async()=>{await pending;return true;},new AbortController().signal);
 await session.disconnect();release();
 await assert.rejects(attempt,/Tool denied or disabled/);
 assert.equal(calls,0);
});

test("rejects duplicate remote tool names across discovery pages",async()=>{
 await assert.rejects(listPages(async cursor=>cursor
  ?{tools:[{name:"read",inputSchema:schema}]}
  :{tools:[{name:"read",inputSchema:schema}],nextCursor:"page-2"}
 ),/Duplicate or excessive tools/);
});

test("rejects repeated and oversized discovery cursors",async()=>{
 await assert.rejects(listPages(async cursor=>cursor
  ?{tools:[],nextCursor:"same"}
  :{tools:[],nextCursor:"same"}
 ),/Invalid discovery cursor/);
 await assert.rejects(listPages(async()=>({tools:[],nextCursor:"x".repeat(4097)})),/Invalid discovery cursor/);
});

test("enforces the aggregate remote-tool limit",async()=>{
 await assert.rejects(listPages(async()=>({tools:Array.from({length:501},(_,i)=>({name:"tool_"+i,inputSchema:schema}))})),/Duplicate or excessive tools/);
});

test("enforces the discovery page limit",async()=>{
 let page=0;
 await assert.rejects(listPages(async()=>({tools:[{name:"tool_"+page++,inputSchema:schema}],nextCursor:"next-"+page})),/Page limit exceeded/);
 assert.equal(page,20);
});

test("rejects schemas exceeding the registration budget",async()=>{
 const registry=new ToolRegistry();
 await assert.rejects(registerServer(registry,"large",port([{name:"read",inputSchema:{type:"object",description:"x".repeat(17000)}}]),new Set(["read"])));
 assert.equal(registry.list().length,0);
});

test("disconnect removes all tools from the server source",async()=>{
 const registry=new ToolRegistry();
 const session=await registerServer(registry,"multi",port([{name:"read",inputSchema:schema},{name:"write",inputSchema:schema}]),new Set(["read","write"]));
 assert.equal(registry.list().length,2);
 await session.disconnect();
 assert.equal(registry.list().length,0);
});


test("disconnect is idempotent and closes the transport only once",async()=>{
 const registry=new ToolRegistry();
 let closed=0;
 const session=await registerServer(registry,"idempotent",{...port(),close:async()=>{closed++;}},new Set(["read"]));
 assert.equal(registry.list().length,1);
 await Promise.all([session.disconnect(),session.disconnect(),session.disconnect()]);
 assert.equal(registry.list().length,0);
 assert.equal(closed,1);
 await session.disconnect();
 assert.equal(closed,1);
});


test("disconnect disables tools before a pending transport close settles",async()=>{
 const registry=new ToolRegistry();
 let release!:()=>void,closeStarted!:()=>void,closed=0;
 const pending=new Promise<void>(resolve=>{release=resolve;});
 const started=new Promise<void>(resolve=>{closeStarted=resolve;});
 const session=await registerServer(registry,"slow-close",{...port(),close:async()=>{closed++;closeStarted();await pending;}},new Set(["read"]));
 const first=session.disconnect();
 await started;
 assert.equal(registry.list().length,0);
 const second=session.disconnect();
 assert.equal(closed,1);
 release();
 await Promise.all([first,second]);
 assert.equal(closed,1);
});

test("rejects malformed discovery pages before exposing remote tools",async()=>{
 for(const page of [
  null,
  {},
  {tools:null},
  {tools:[null]},
  {tools:[{name:"../escape",inputSchema:schema}]},
  {tools:[{name:"read",inputSchema:[]}]},
  {tools:[{name:"read",inputSchema:schema,description:42}]},
 ]){
  await assert.rejects(listPages(async()=>page as never));
 }
});

test("rejects malformed cursors rather than silently ending discovery",async()=>{
 for(const nextCursor of [null,42,{},[]]){
  await assert.rejects(listPages(async()=>({tools:[],nextCursor} as never)),/Invalid discovery cursor/);
 }
});

test("accepts an empty terminal cursor",async()=>{
 const tools=await listPages(async()=>({tools:[{name:"read",inputSchema:schema}],nextCursor:""}));
 assert.equal(tools.length,1);
});
