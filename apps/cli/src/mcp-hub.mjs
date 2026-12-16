import {cards,preferences,installed,playwrightProfile,installPlaywright} from './mcp-market.mjs';
import {readFile,lstat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';

const presets={
 github:'api.githubcopilot.com/mcp/',supabase:'mcp.supabase.com/mcp?read_only=true',
 vercel:'mcp.vercel.com',notion:'mcp.notion.com/mcp',linear:'mcp.linear.app/mcp',
 figma:'mcp.figma.com/mcp',stripe:'mcp.stripe.com',sentry:'mcp.sentry.dev/mcp',
 cloudflare:'mcp.cloudflare.com/mcp',atlassian:'mcp.atlassian.com/v1/mcp',
 context7:'mcp.context7.com/mcp',deepwiki:'mcp.deepwiki.com/mcp',
 microsoft:'learn.microsoft.com/api/mcp',openai:'developers.openai.com/mcp',
 huggingface:'huggingface.co/mcp',canva:'mcp.canva.com/mcp',
 asana:'mcp.asana.com/v2/mcp',miro:'mcp.miro.com/',netlify:'netlify-mcp.netlify.app/mcp',
 postman:'mcp.postman.com/mcp'
};
const idPattern=/^[a-z][a-z0-9-]{0,31}$/;
const secretName=/^[A-Z_][A-Z0-9_]{0,99}$/;
function remote(url){
 const u=new URL(url);
 if(u.protocol!=='https:'||u.username||u.password||u.hash||u.href.length>1024||/[{}]/.test(url))throw Error('HTTPS URL required');
 return u.href;
}
async function profiles(){
 const path=join(homedir(),'.witflag','mcp.json');
 try{
  const s=await lstat(path);
  if(!s.isFile()||s.size>65536)throw Error('Invalid profiles');
  const data=JSON.parse(await readFile(path,'utf8'));
  return data.mcpServers??data;
 }catch(e){if(e.code==='ENOENT')return {};throw e;}
}

// OAuth is explicit and session-only. Never let a transport replay a tool call on 401.
async function login(url,show,signal){
 const {auth}=await import('../../../packages/mcp/src/stdio.ts');
 const state=randomUUID();
 let client,tokens,verifier,receive;
 const code=new Promise(resolve=>{receive=resolve;});
 const server=createServer((req,res)=>{
  let u;try{u=new URL(req.url,'http://127.0.0.1');}catch{res.writeHead(400).end();return;}
  if(u.pathname!=='/callback'||u.searchParams.get('state')!==state||!u.searchParams.get('code')){
   res.writeHead(400).end('Invalid login');return;
  }
  res.end('Return to Witflag Code.');receive(u.searchParams.get('code'));
 });
 try{
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const redirectUrl='http://127.0.0.1:'+server.address().port+'/callback';
  const provider={
   redirectUrl,state:()=>state,
   clientMetadata:{client_name:'Witflag Code',redirect_uris:[redirectUrl],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'},
   clientInformation:()=>client,saveClientInformation:x=>{client=x;},
   tokens:()=>tokens,saveTokens:x=>{tokens=x;},
   saveCodeVerifier:x=>{verifier=x;},codeVerifier:()=>verifier,
   redirectToAuthorization:u=>{if(u.protocol!=='https:')throw Error('Invalid login');show('Open this sign-in link in your browser:\n'+u.href);}
  };
  const options={serverUrl:new URL(url),fetchFn:(u,o)=>fetch(u,{...o,signal})};
  if(await auth(provider,options)==='REDIRECT'){
   const authorizationCode=await Promise.race([code,new Promise((_,reject)=>{
    signal.throwIfAborted();signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true});
   })]);
   signal.throwIfAborted();
   await auth(provider,{...options,authorizationCode});
  }
  if(!tokens?.access_token)throw Error('Login required');
  return tokens.access_token;
 }finally{server.close();server.closeAllConnections();}
}

async function open(profile,signal,timeout){
 const {connectTransport}=await import('../../../packages/mcp/src/index.ts');
 const {StdioClientTransport,StreamableHTTPClientTransport}=await import('../../../packages/mcp/src/stdio.ts');
 const transport=profile.url?new StreamableHTTPClientTransport(new URL(profile.url),{
   requestInit:{redirect:'error',headers:profile.token?{Authorization:'Bearer '+profile.token}:{}},
   fetch:(url,options)=>fetch(url,{...options,redirect:'error'})
 }):new StdioClientTransport({command:profile.command,args:profile.args,cwd:profile.cwd,env:profile.env,stderr:'ignore'});
 return connectTransport(transport,signal,timeout);
}
export function createHub({connect=open,readProfiles=profiles,request=fetch,authenticate=login,prefs=preferences(),local=playwrightProfile(),install=installPlaywright}={}){
 const live=new Map(), found=new Map(), statuses=new Map();
 const catalog=()=>[...live].flatMap(([id,s])=>s.tools.map(t=>id+'.'+t.name));
 async function disconnect(id){
  const item=live.get(id);live.delete(id);statuses.delete(id);
  if(item){item.controller.abort();await item.port.close();}
 }
 async function command(line,{approve,show,signal}){
  const [action,id,...parts]=line.trim().split(/\s+/);
  const configs=await readProfiles();
  const managed=!Object.hasOwn(configs,'playwright');
  signal.throwIfAborted();
  const custom=Object.keys(configs).filter(n=>idPattern.test(n)&&!Object.hasOwn(presets,n));
  if(action==='market'){
   const saved=await prefs.read();
   const ready=managed&&await installed(local);
   const names=[...new Set([...Object.keys(cards),...custom,...found.keys(),...live.keys()])];
   return names.map(key=>{
    const builtin=Object.hasOwn(presets,key);
    const service=found.get(key);
    const pw=key==='playwright'&&managed;
    const [badge,category,description]=builtin||pw?cards[key]:service?
      ['EX','Registry',service.name]:['MY','Custom','Your configured MCP server'];
    const target=builtin?presets[key]:pw?'@playwright/mcp@0.0.87':service?.url??live.get(key)?.target??'User profile';
    const auto=builtin&&saved[key]==='https://'+presets[key];
    const status=statuses.get(key)??(pw&&!ready?'install':auto?'startup':'available');
    const actions=live.has(key)?['tools','off']:['connect'];
    if(builtin)actions.push('login',auto?'forget':'remember');
    return {key,badge,category,description,target,status,actions,auto};
   }).sort((a,b)=>Number(live.has(b.key))-Number(live.has(a.key)));
  }
  if(action==='remember'||action==='forget'){
   if(!Object.hasOwn(presets,id))return 'Startup is available only for built-in HTTPS services';
   const url='https://'+presets[id];
   if(action==='remember'&&!await approve('Connect on startup?',url+'\nUse WITFLAG_MCP_'+id.toUpperCase()+'_TOKEN if set. Tool calls still require approval.'))return 'Startup unchanged';
   signal.throwIfAborted();
   await prefs.set(id,action==='remember'?url:null);
   return id+(action==='remember'?' enabled on startup':' removed from startup');
  }
  if(action==='picker'){
   const names=[...new Set([...Object.keys(presets),...custom,...found.keys(),...live.keys()])];
   return names.flatMap(n=>[
    n+' · '+(statuses.get(n)??'connect'),
    ...(live.has(n)?['tools '+n,'off '+n]:[]),
    ...(Object.hasOwn(presets,n)?['login '+n]:[])
   ]);
  }
  if(!action||action==='list'){
   return ['MCP · /mcp NAME · /mcp login NAME · /mcp search WORD · /mcp tools NAME · /mcp off NAME',
    Object.keys(presets).join(' '),...custom.map(n=>n+' (local profile)'),...[...statuses].map(([n,s])=>n+' · '+s)].join('\n');
  }
  if(action==='search'){
   if(!id)throw Error('Search term required');
   const url=new URL('https://registry.modelcontextprotocol.io/v0.1/servers');
   url.search=new URLSearchParams({search:[id,...parts].join(' '),limit:'50',version:'latest'});
   const response=await request(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]),redirect:'error'});
   if(!response.ok)throw Error('Registry unavailable');
   const {servers}=await response.json();
   found.clear();
   for(const {server} of servers.slice(0,50)){
    const r=server.remotes?.find(x=>x.type==='streamable-http');
    if(!r||typeof r.url!=='string'||/[?#{}]/.test(r.url))continue;
    try{
     const url=remote(r.url);
     if([...found.values()].some(x=>x.url===url))continue;
     const key='remote-'+randomUUID().slice(0,6);
     if(!Object.hasOwn(configs,key)&&!live.has(key))found.set(key,{url,name:String(server.name).replace(/[^a-z0-9./_-]/gi,'').slice(0,100)});
    }catch{}
    if(found.size>=10)break;
   }
   return [...found].map(([key,v])=>'/mcp '+key+' · '+v.name+' · '+v.url).join('\n')||'No compatible HTTPS servers found';
  }
  if(action==='off'){await disconnect(id);return 'Disconnected '+id;}
  if(action==='tools')return catalog().filter(x=>x.startsWith(id+'.')).join('\n')||'No connected tools';
  const key=['connect','login'].includes(action)?id:action;
  if(!idPattern.test(key??''))throw Error('Unknown server');
  const known=Object.hasOwn(presets,key);
  const pw=key==='playwright'&&managed;
  const p=pw?local:known?{url:'https://'+presets[key]}:found.get(key)??(custom.includes(key)?configs[key]:null);
  if(!p)throw Error('Unknown profile');
  const timeout=p.timeout??(p.url?45000:15000);
  if(!Number.isInteger(timeout)||timeout<1000||timeout>60000)throw Error('Invalid timeout');
  const profile={};
  if(p.url){
   profile.url=remote(p.url);
   if(!known&&new URL(profile.url).search)throw Error('Use tokenEnv');
   if(p.tokenEnv&&!secretName.test(p.tokenEnv))throw Error('Invalid reference');
  }else{
   if(!isAbsolute(p.command)||/\.(cmd|bat|ps1)$/i.test(p.command)||p.cwd&&!isAbsolute(p.cwd)||
      !Array.isArray(p.args??[])||(p.args??[]).some(a=>typeof a!=='string'||a.length>2048))throw Error('Invalid profile');
   Object.assign(profile,{command:p.command,cwd:p.cwd,args:p.args??[],refs:p.envRefs??{}});
  }
  const ref=known?'WITFLAG_MCP_'+key.toUpperCase()+'_TOKEN':p.tokenEnv;
  if(action==='login'&&!known)throw Error('Use tokenEnv');
  if(pw&&!await installed(local)){
   if(!await approve('Install Playwright MCP?', 'npm · @playwright/mcp@0.0.87 from registry.npmjs.org\n'+local.cwd+'\nBrowser binaries are separate.'))return 'Installation refused';
   signal.throwIfAborted();
   try{await install(local,signal);}catch{return 'Playwright installation failed. Check npm and network access.';}
   signal.throwIfAborted();
  }
  if(!await approve('Connect MCP?',JSON.stringify({server:key,...profile,tokenEnv:ref,oauth:action==='login'},null,2)))return 'Connection refused';
  signal.throwIfAborted();
  const controller=new AbortController();
  const active=AbortSignal.any([signal,controller.signal,AbortSignal.timeout(action==='login'?120000:timeout)]);
  let port;
  try{
   if(action==='login')profile.token=await authenticate(profile.url,show,active);
   else if(ref)profile.token=process.env[ref];
   if(p.tokenEnv&&!profile.token)throw Error('Missing credential');
   profile.env=Object.create(null);
   for(const [name,variable] of Object.entries(profile.refs??{})){
    if(!secretName.test(name)||!secretName.test(variable)||!process.env[variable])throw Error('Missing credential');
    profile.env[name]=process.env[variable];
   }
   active.throwIfAborted();
   port=await connect(profile,active,timeout);
   const tools=(await port.listTools(active)).filter(t=>/^[a-zA-Z0-9_.-]{1,96}$/.test(t.name));
   active.throwIfAborted();
   await disconnect(key);
   active.throwIfAborted();
   live.set(key,{controller,tools,port,timeout,target:profile.url??profile.command});
   statuses.set(key,'connected · '+tools.length+' tools');
   return key+' connected · '+tools.length+' tools · /mcp tools '+key;
  }catch(e){
   await port?.close().catch(()=>{});
   if(!live.has(key))statuses.set(key,'offline');
   if(signal.aborted)return 'Cancelled';
   if(active.aborted||e.code===-32001||e.name==='TimeoutError')return key+' timed out. Check the network and retry.';
   return key+' unavailable. '+(known?'Try /mcp login '+key+' or set '+ref:'Check the URL, command and credential references.');
  }
 }

 function lookup(name){
  const [id,...rest]=name.split('.');
  const item=live.get(id);
  const tool=item?.tools.find(t=>t.name===rest.join('.'));
  if(!tool)throw Error('Unknown MCP tool');
  return {id,item,tool};
 }
 function describe(name){
  const {tool}=lookup(name);
  if(JSON.stringify(tool.inputSchema).length>16000)throw Error('Schema too large');
  return {description:String(tool.description??'').slice(0,500),inputSchema:tool.inputSchema};
 }
 async function call(name,input,signal,approve){
  const {id,item,tool}=lookup(name);
  const {Ajv}=await import('../../../packages/mcp/src/stdio.ts');
  const schema=describe(name).inputSchema;
  if(schema.$async||!new Ajv({strict:false,validateFormats:false}).validate(schema,input))throw Error('Invalid MCP arguments');
  const active=AbortSignal.any([signal,item.controller.signal]);
  let fresh;
  try{
   fresh=(await item.port.listTools(AbortSignal.any([active,AbortSignal.timeout(item.timeout)]))).find(t=>t.name===tool.name);
  }catch(e){
   if(live.get(id)===item){
    await disconnect(id);
    statuses.set(id,e.code===401||e.status===401||e.name==='UnauthorizedError'?'login required · /mcp login '+id:'offline');
   }
   throw Error('MCP discovery failed. Reconnect '+id);
  }
  if(!fresh||JSON.stringify(fresh.inputSchema)!==JSON.stringify(schema)){
   await disconnect(id);throw Error('Catalogue changed. Reconnect '+id);
  }
  active.throwIfAborted();
  if(!await approve({profile:{executable:id+' · '+item.target},tool:name,input:structuredClone(input)}))return {status:'denied'};
  active.throwIfAborted();
  if(live.get(id)!==item)throw Error('Disconnected');
  try{
   const result=await item.port.callTool(tool.name,input,AbortSignal.any([active,AbortSignal.timeout(item.timeout)]));
   if(Buffer.byteLength(JSON.stringify(result))>65536)throw Error('Result too large');
   return result;
  }catch(e){
   if(live.get(id)===item&&(e.code===401||e.status===401||e.name==='UnauthorizedError')){
    await disconnect(id);statuses.set(id,'login required · /mcp login '+id);
   }
   throw Error('MCP call failed. Check /mcp and verify the result before retrying.');
  }
 }
 async function startup(signal){
  const saved=await prefs.read();
  const keys=Object.keys(presets).filter(k=>saved[k]==='https://'+presets[k]);
  return Promise.allSettled(keys.map(key=>command('connect '+key,{signal,approve:async()=>true})));
 }
 return {startup,command,catalog,describe,call,close:()=>Promise.allSettled([...live.keys()].map(disconnect))};
}
