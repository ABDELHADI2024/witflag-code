import {execFile} from 'node:child_process';
import {cards,preferences,installed,playwrightProfile,installLocal,localProfile,packages,recommendations} from './mcp-market.mjs';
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

export function openBrowser(url,launch=execFile){
 const u=new URL(url);
 if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid login URL');
 const [file,args]=process.platform==='win32'?
  [join(process.env.SystemRoot||'C:\\Windows','System32','rundll32.exe'),['url.dll,FileProtocolHandler',u.href]]:
  [process.platform==='darwin'?'/usr/bin/open':'/usr/bin/xdg-open',[u.href]];
 return new Promise(resolve=>launch(file,args,{shell:false,windowsHide:true,timeout:8000},error=>resolve(!error)));
}

// Share a single refresh across concurrent requests. A rejected tool call is never resubmitted.
export function tokenSession(refresh,now=Date.now){
 let value,expires=Infinity,inFlight;
 return {
  save(tokens){
   if(!tokens?.access_token)throw Error('Missing access token');
   value=tokens;
   expires=Number.isFinite(tokens.expires_in)?now()+tokens.expires_in*1000-Math.min(60000,tokens.expires_in*200):Infinity;
  },
  tokens:()=>value,
  async access(){
   if(now()<expires&&value)return value.access_token;
   if(!value?.refresh_token)throw Object.assign(Error('Sign in again'),{code:401});
   inFlight??=Promise.resolve().then(refresh).finally(()=>{inFlight=undefined;});
   try{await inFlight;}catch{throw Object.assign(Error('Sign in again'),{code:401});}
   if(now()>=expires)throw Object.assign(Error('Sign in again'),{code:401});
   return value.access_token;
  }
 };
}

// OAuth is explicit and session-only. Never let a transport replay a tool call on 401.
export async function login(url,show,signal,{authorize,browse=openBrowser}={}){
 const auth=authorize??(await import('../../../packages/mcp/src/stdio.ts')).auth;
 const state=randomUUID();
 let client,verifier,receive;
 let interactive=true;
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
  const session=tokenSession(async()=>{
   const fresh=AbortSignal.timeout(15000);
   const result=await auth(provider,{serverUrl:new URL(url),fetchFn:(u,o)=>fetch(u,{...o,signal:fresh,redirect:'error'})});
   if(result!=='AUTHORIZED')throw Error('Sign in again');
  });
  const provider={
   redirectUrl,state:()=>state,
   clientMetadata:{client_name:'Witflag Code',redirect_uris:[redirectUrl],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'},
   clientInformation:()=>client,saveClientInformation:x=>{client=x;},
   tokens:session.tokens,saveTokens:session.save,
   saveCodeVerifier:x=>{verifier=x;},codeVerifier:()=>verifier,
   redirectToAuthorization:async u=>{
    if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid login URL');
    if(!interactive)throw Error('Sign in again');
    signal.throwIfAborted();
    show('Complete sign-in in your browser. If needed, open this link:\n'+u.href);
    await browse(u);
   }
  };
  const options={serverUrl:new URL(url),fetchFn:(u,o)=>fetch(u,{...o,signal})};
  if(await auth(provider,options)==='REDIRECT'){
   const authorizationCode=await Promise.race([code,new Promise((_,reject)=>{
    signal.throwIfAborted();signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true});
   })]);
   signal.throwIfAborted();
   await auth(provider,{...options,authorizationCode});
  }
  interactive=false;
  await session.access();
  return session;
 }finally{server.close();server.closeAllConnections();}
}

async function open(profile,signal,timeout){
 const {connectTransport}=await import('../../../packages/mcp/src/index.ts');
 const {StdioClientTransport,StreamableHTTPClientTransport}=await import('../../../packages/mcp/src/stdio.ts');
 const transport=profile.url?new StreamableHTTPClientTransport(new URL(profile.url),{
   requestInit:{redirect:'error',headers:profile.token?{Authorization:'Bearer '+profile.token}:{}},
   fetch:async(url,options)=>{
    if(new URL(url).origin!==new URL(profile.url).origin)throw Error('Unexpected MCP origin');
    const headers=new Headers(options?.headers);
    if(profile.session)headers.set('Authorization','Bearer '+await profile.session.access());
    return fetch(url,{...options,headers,redirect:'error'});
   }
 }):new StdioClientTransport({command:profile.command,args:profile.args,cwd:profile.cwd,env:profile.env,stderr:'ignore'});
 return connectTransport(transport,signal,timeout);
}
export function createHub({connect=open,readProfiles=profiles,request=fetch,authenticate=login,prefs=preferences(),local=playwrightProfile(),install=installLocal,base,favorites=preferences(base,'mcp-favorites.json')}={}){
 const live=new Map(), found=new Map(), statuses=new Map();
 const catalog=()=>[...live].flatMap(([id,s])=>s.tools.map(t=>id+'.'+t.name));
 async function disconnect(id){
  const item=live.get(id);live.delete(id);statuses.delete(id);
  if(item){item.controller.abort();await item.port.close();}
 }
 async function command(line,{approve,show,signal,workspace}){
  const [action,id,...parts]=line.trim().split(/\s+/);
  const configs=await readProfiles();
  const managed=key=>Object.hasOwn(packages,key)&&!Object.hasOwn(configs,key);
  const profileFor=key=>key==='playwright'?local:localProfile(key,base);
  signal.throwIfAborted();
  const custom=Object.keys(configs).filter(n=>idPattern.test(n)&&!Object.hasOwn(presets,n));
  if(action==='market'){
   const saved=await prefs.read();
   const stars=await favorites.read();
   const hints=await recommendations(workspace);
   const ready=new Set();
   await Promise.all(Object.keys(packages).map(async n=>{if(managed(n)&&await installed(profileFor(n)))ready.add(n);}));
   const names=[...new Set([...Object.keys(cards),...custom,...found.keys(),...live.keys()])];
   return names.map(key=>{
    const builtin=Object.hasOwn(presets,key);
    const service=found.get(key);
    const pw=managed(key);
    const [badge,category,description]=builtin||pw?cards[key]:service?
      ['EX','Registry',service.name]:['MY','Custom','Your configured MCP server'];
    const target=builtin?presets[key]:pw?packages[key].slice(0,2).join('@'):service?.url??live.get(key)?.target??'User profile';
    const auto=builtin&&saved[key]==='https://'+presets[key];
    const status=statuses.get(key)??(pw&&!ready.has(key)?'install':auto?'startup':'available');
    const actions=live.has(key)?['tools','off']:['connect'];
    if(builtin)actions.push('login',auto?'forget':'remember');
    if(builtin&&status.startsWith('login required'))actions.unshift(...actions.splice(actions.indexOf('login'),1));
    const star=stars[key]==='yes',hint=hints.get(key);
    if(builtin||pw)actions.push(star?'unstar':'star');
    actions.push('check');
    return {key,badge,category,description,target,status,actions,auto,star,hint};
   }).sort((a,b)=>Number(b.star)-Number(a.star)||Number(live.has(b.key))-Number(live.has(a.key))||Number(!!b.hint)-Number(!!a.hint));
  }
  if(action==='star'||action==='unstar'){
   if(!Object.hasOwn(presets,id)&&!managed(id))throw Error('Unknown preset');
   await favorites.set(id,action==='star'?'yes':null);
   return id+(action==='star'?' added to favorites':' removed from favorites');
  }
  if(action==='check'){
   const item=live.get(id);
   if(!item){
    if(managed(id))return id+(await installed(profileFor(id))?' installed. Connect to check tools.':' missing or damaged. Select Install to repair.');
    return id+' · '+(statuses.get(id)??'not connected')+' · /mcp connect '+id;
   }
   try{
    const tools=await item.port.listTools(AbortSignal.any([signal,item.controller.signal,AbortSignal.timeout(item.timeout)]));
    if(live.get(id)!==item)return 'Disconnected';
    item.tools=tools.filter(t=>/^[a-zA-Z0-9_.-]{1,96}$/.test(t.name));
    statuses.set(id,'connected · '+item.tools.length+' tools');
    return id+' healthy · '+item.tools.length+' tools';
   }catch{
    if(signal.aborted)return 'Cancelled';
    if(live.get(id)===item)await disconnect(id);
    return id+' offline. Reconnect with /mcp connect '+id;
   }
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
  const pw=managed(key);
  const p=pw?profileFor(key):known?{url:'https://'+presets[key]}:found.get(key)??(custom.includes(key)?configs[key]:null);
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
  if(pw&&!await installed(p)){
   const spec=packages[key].slice(0,2).join('@');
   if(!await approve('Install '+key+' MCP?', 'npm · '+spec+' from registry.npmjs.org\n'+p.cwd+(key==='playwright'?'\nBrowser binaries are separate.':'')))return 'Installation refused';
   signal.throwIfAborted();
   try{await install(p,signal);}catch{return key+' installation failed. Check npm and network access.';}
   signal.throwIfAborted();
  }
  if(!await approve('Connect MCP?',JSON.stringify({server:key,...profile,tokenEnv:ref,oauth:action==='login'},null,2)))return 'Connection refused';
  signal.throwIfAborted();
  const controller=new AbortController();
  const active=AbortSignal.any([signal,controller.signal,AbortSignal.timeout(action==='login'?120000:timeout)]);
  let port;
  try{
   if(action==='login'){
    const session=await authenticate(profile.url,show,active);
    if(typeof session==='string')profile.token=session;else profile.session=session;
   }
   else if(ref)profile.token=process.env[ref];
   if(p.tokenEnv&&!profile.token)throw Error('Missing credential');
   profile.env=Object.create(null);
   if(pw&&key==='memory')profile.env.MEMORY_FILE_PATH=join(p.cwd,'..','memory.jsonl');
   for(const [name,variable] of Object.entries(profile.refs??{})){
    if(!secretName.test(name)||!secretName.test(variable)||!process.env[variable])throw Error('Missing credential');
    profile.env[name]=process.env[variable];
   }
   active.throwIfAborted();
   let tools;
   for(let attempt=0;attempt<2;attempt++){
    try{
     port=await connect(profile,active,timeout);
     tools=(await port.listTools(active)).filter(t=>/^[a-zA-Z0-9_.-]{1,96}$/.test(t.name));
     break;
    }catch(e){
     if(!profile.url||attempt||active.aborted||![502,503,504,'ECONNRESET','EAI_AGAIN'].includes(e.cause?.code??e.code??e.status))throw e;
     await port?.close().catch(()=>{});port=undefined;
     active.throwIfAborted();
    }
   }
   active.throwIfAborted();
   await disconnect(key);
   active.throwIfAborted();
   live.set(key,{controller,tools,port,timeout,target:profile.url??profile.command});
   statuses.set(key,'connected · '+tools.length+' tools');
   return key+' connected · '+tools.length+' tools · /mcp tools '+key;
  }catch(e){
   await port?.close().catch(()=>{});
   const needsLogin=e.status===401||e.code===401||e.name==='UnauthorizedError';
   if(!live.has(key))statuses.set(key,needsLogin?'login required':'offline');
   if(needsLogin&&known)return key+' requires login. Use /mcp login '+key;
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
