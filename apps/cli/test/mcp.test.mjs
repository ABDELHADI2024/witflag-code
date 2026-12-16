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

import {createHub} from '../src/mcp-hub.mjs';
import {listPages} from '../../../packages/mcp/src/index.ts';
const opts=()=>({signal:AbortSignal.timeout(30000),approve:async()=>true,show:()=>{}});
test('MCP rejects repeated pagination cursors',async()=>{
 await assert.rejects(listPages(async()=>({tools:[],nextCursor:'loop'})),/cursor/);
});

test('two real stdio servers expose paginated search on absolute Node paths',async()=>{
 const code=`
 import {createInterface} from 'node:readline';
 for await(const line of createInterface({input:process.stdin})){
  const {method,id,params}=JSON.parse(line);
  if(id===undefined)continue;
  const tool=name=>({name,inputSchema:{type:'object',properties:{q:{type:'string'}},required:['q']}});
  const result=method==='initialize'?{protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'fixture',version:'1'}}:
   method==='tools/list'?(params?.cursor?{tools:[tool('search')]}:{tools:[tool('first')],nextCursor:'p2'}):
   {content:[{type:'text',text:process.argv[1]+params.arguments.q}]};
  console.log(JSON.stringify({jsonrpc:'2.0',id,result}));
 }`;
 const config=n=>({command:process.execPath,args:['--input-type=module','-e',code,n]});
 const hub=createHub({readProfiles:async()=>({alpha:config('a'),beta:config('b')})});
 try{
  const options=opts();
  await Promise.all(['alpha','beta'].map(async name=>assert.match(await hub.command(name,options),/connected/)));
  assert.deepEqual(hub.catalog().sort(),['alpha.first','alpha.search','beta.first','beta.search']);
  await assert.rejects(hub.call('alpha.search',{q:1},options.signal,options.approve),/Invalid MCP/);
  assert.deepEqual(await hub.call('beta.search',{q:'x'},options.signal,async()=>false),{status:'denied'});
  for(const name of ['alpha','beta']){
   const result=await hub.call(name+'.search',{q:'x'},options.signal,options.approve);
   assert.equal(result.content[0].text,name[0]+'x');
  }
 }finally{await hub.close();}
});

test('MCP handles credential expiry, schema drift and disconnection without replay',async()=>{
 let calls=0,changed=false;
 const options=opts();
 const hub=createHub({readProfiles:async()=>({}),authenticate:async()=>'fixture',
  connect:async()=>({listTools:async()=>[{name:'search',inputSchema:{type:'object',title:changed?'new':'old'}}],
  close:async()=>{},callTool:async()=>{
   calls++;throw Object.assign(Error('expired'),{code:401});
  }})});
 await hub.command('login github',options);
 const call=(approve=options.approve)=>hub.call('github.search',{},options.signal,approve);
 await assert.rejects(call());
 assert.equal(calls,1);
 assert.match(await hub.command('list',options),/login required/);
 await hub.command('login github',options);
 changed=true;
 await assert.rejects(call(),/Catalogue changed/);
 await hub.command('login github',options);
 await assert.rejects(call(async()=>{await hub.close();return true;}));
 assert.equal(calls,1);
});
