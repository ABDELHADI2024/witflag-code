import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mcpCommand} from '../src/mcp.mjs';
test('real MCP stdio discovery and echo',{timeout:45000},async()=>{
 const profile={executable:process.execPath,args:[fileURLToPath(new URL('../fixtures/mcp-server.mjs',import.meta.url))]};
 const tools=await mcpCommand({...profile,signal:AbortSignal.timeout(15000)});
 assert.equal(tools[0].name,'echo');
 const result=await mcpCommand({...profile,tool:'echo',input:{text:'witflag-live'},signal:AbortSignal.timeout(15000)});
 assert.equal(result.content[0].text,'witflag-live');
});
