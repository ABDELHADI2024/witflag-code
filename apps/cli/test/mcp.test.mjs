import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mcpCommand} from '../src/mcp.mjs';
test('MCP allowlist and validation',async()=>{
 let closed=0,calls=0;
 const connect=async()=>({listTools:async()=>[{name:'echo',inputSchema:{type:'object',properties:{text:{type:'string'}},required:['text'],additionalProperties:false}}],callTool:async(name,args)=>{calls++;return args;},close:async()=>{closed++;}});
 const base={executable:process.execPath,signal:new AbortController().signal,connect};
 assert.equal((await mcpCommand(base))[0].name,'echo');
 assert.deepEqual(await mcpCommand({...base,tool:'echo',input:{text:'hi'}}),{text:'hi'});
 await assert.rejects(mcpCommand({...base,tool:'echo',input:{text:1}}));
 assert.equal(calls,1);assert.equal(closed,3);
});
