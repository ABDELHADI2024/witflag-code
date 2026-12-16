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

test('Build discovers and invokes an approved tool over loopback Streamable HTTP',async()=>{
 const {createServer}=await import('node:http');
 const {StreamableHTTPClientTransport}=await import('../../../packages/mcp/src/stdio.ts');
 const {connectTransport}=await import('../../../packages/mcp/src/index.ts');
 const {inspectAgent}=await import('../src/agent.mjs');
 let calls=0,approvals=0,turn=0;
 const server=createServer(async(req,res)=>{
  if(req.method!=='POST'){res.writeHead(405).end();return;}
  let body='';
  for await(const chunk of req)body+=chunk;
  const {id,method,params}=JSON.parse(body);
  if(id===undefined){res.writeHead(202).end();return;}
  let result;
  if(method==='initialize')result={protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'http-fixture',version:'1'}};
  else if(method==='tools/list')result={tools:[{name:'search',inputSchema:{type:'object',required:['query'],properties:{query:{type:'string'}}}}]};
  else if(method==='tools/call'){
   calls++;
   result={content:[{type:'text',text:'found '+params.arguments.query}]};
  }else{res.writeHead(400).end();return;}
  res.writeHead(200,{'Content-Type':'application/json'});
  res.end(JSON.stringify({jsonrpc:'2.0',id,result}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const hub=createHub({readProfiles:async()=>({}),connect:async(_profile,signal)=>
  connectTransport(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+server.address().port+'/mcp')),signal)});
 try{
  const options=opts();
  assert.match(await hub.command('github',options),/connected/);
  await inspectAgent({workspace:process.cwd(),provider:'openai',model:'test',goal:'find invoice',
   mcpHub:hub,signal:options.signal,approveMcp:async p=>{approvals++;assert.equal(p.tool,'github.search');return true;},
   request:async r=>{
    turn++;
    if(turn===1)r.onToolCall({id:'one',name:'find_mcp',argumentsJson:JSON.stringify({query:'github.search'})});
    else if(turn===2){
     assert.match(r.history.at(-1).content,/inputSchema/);
     r.onToolCall({id:'two',name:'call_mcp',argumentsJson:JSON.stringify({tool:'github.search',inputJson:JSON.stringify({query:'invoice'})})});
    }else{assert.match(r.history.at(-1).content,/found invoice/);r.onText('done');}
   }});
  assert.deepEqual([calls,approvals,turn],[1,1,3]);
 }finally{await hub.close();server.close();server.closeAllConnections();}
});
