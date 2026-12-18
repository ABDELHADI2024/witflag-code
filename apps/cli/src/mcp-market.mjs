import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
import {lstat,mkdir,readFile,rename,writeFile,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

export const cards={
 github:['GH','Code','Review pull requests, repositories and issues'],
 memory:['ME','Local','Store a local knowledge graph shared across your projects'],
 thinking:['ST','Local','Break a complex task into reasoning steps'],
 'context7-local':['C7','Local','Run the Context7 client locally, queries go to Context7'],
 supabase:['SU','Data','Inspect databases and projects in read-only mode'],
 vercel:['VE','Cloud','Check deployments, projects and logs'],
 playwright:['PW','Browser','Test web pages in an isolated browser session'],
 notion:['NO','Work','Find pages and manage notes'],
 linear:['LI','Work','Track issues and projects'],
 figma:['FI','Design','Inspect components and design files'],
 stripe:['ST','Payments','Explore customers and payment activity'],
 sentry:['SE','Code','Investigate errors and traces'],
 cloudflare:['CF','Cloud','Manage edge services and infrastructure'],
 atlassian:['AT','Work','Search Jira issues and Confluence pages'],
 context7:['C7','Docs','Find current library documentation'],
 deepwiki:['DW','Docs','Explore open-source repositories'],
 microsoft:['MS','Docs','Search Microsoft Learn documentation'],
 openai:['AI','Docs','Search OpenAI developer documentation'],
 huggingface:['HF','AI','Find models, datasets and spaces'],
 canva:['CA','Design','Create and manage visual assets'],
 asana:['AS','Work','Organize projects and tasks'],
 miro:['MI','Design','Collaborate on whiteboards'],
 netlify:['NE','Cloud','Manage sites and deploy projects'],
 postman:['PO','Code','Work with API collections and requests']
};

const root=()=>join(homedir(),'.witflag');
export const packages={
 playwright:['@playwright/mcp','0.0.87','cli.js'],
 memory:['@modelcontextprotocol/server-memory','2.2.3','dist/index.js'],
 thinking:['@modelcontextprotocol/server-sequential-thinking','2.2.1','dist/index.js'],
 'context7-local':['@upstash/context7-mcp','4.9.13','dist/index.js']
};
export function localProfile(key,base=root()){
 const [name,version,entry]=packages[key];
 const cwd=join(base,'servers',key+'-'+version);
 const args=[join(cwd,'node_modules',name,entry)];
 if(key==='playwright')args.push('--isolated');
 return {key,command:process.execPath,cwd,args,timeout:30000};
}
export const playwrightProfile=base=>localProfile('playwright',base);
export async function installed(profile){
 try{
  const [name,version,entry]=packages[profile.key];
  const dir=join(profile.cwd,'node_modules',name);
  const manifest=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));
  return manifest.name===name&&manifest.version===version&&(await lstat(join(dir,entry))).isFile();
 }catch{return false;}
}
export async function installLocal(profile,signal,run=promisify(execFile)){
 const [name,version]=packages[profile.key];
 const parent=dirname(profile.cwd);
 await mkdir(parent,{recursive:true,mode:0o700});
 const stage=join(parent,'install-'+randomUUID());
 await mkdir(stage,{mode:0o700});
 try{
  const bin=dirname(process.execPath);
  const npm=process.platform==='win32'?join(bin,'node_modules','npm','bin','npm-cli.js'):join(bin,'npm');
  const env={};
  for(const name of ['PATH','HOME','USERPROFILE','TEMP','TMP','SystemRoot','APPDATA','LOCALAPPDATA','HTTPS_PROXY','NO_PROXY','NODE_EXTRA_CA_CERTS']){
   if(process.env[name])env[name]=process.env[name];
  }
  await run(process.execPath,[npm,'install','--prefix',stage,'--ignore-scripts','--no-audit','--no-fund',
   '--registry=https://registry.npmjs.org/',name+'@'+version],{env,cwd:stage,signal,timeout:120000,windowsHide:true});
  signal.throwIfAborted();
  if(!await installed({...profile,cwd:stage}))throw Error('Incomplete installation');
  // Preserve any interrupted or damaged installation, including user data.
  let moved=false;
  const backup=profile.cwd+'.backup-'+randomUUID();
  try{await rename(profile.cwd,backup);moved=true;}catch(e){if(e.code!=='ENOENT')throw e;}
  try{await rename(stage,profile.cwd);}catch(e){if(moved)await rename(backup,profile.cwd);throw e;}
 }finally{await rm(stage,{recursive:true,force:true});}
}

// Save only the exact approved preset destinations. No commands, tokens or registry entries.
export function preferences(base=root(),file='mcp-startup.json'){
 const path=join(base,file);
 async function read(){
  try{
   const stat=await lstat(path);
   if(!stat.isFile()||stat.size>16384)throw Error('Invalid preferences');
   const entries=JSON.parse(await readFile(path,'utf8'));
   return Object.fromEntries(Object.entries(entries).filter(([k,v])=>Object.hasOwn(cards,k)&&typeof v==='string'));
  }catch(e){if(e.code==='ENOENT')return {};throw e;}
 }
 return {read,async set(key,url){
  const entries=await read();
  if(url)entries[key]=url;else delete entries[key];
  await mkdir(base,{recursive:true,mode:0o700});
  const temp=path+'.'+randomUUID();
  try{
   await writeFile(temp,JSON.stringify(entries),{flag:'wx',mode:0o600});
   await rename(temp,path);
  }finally{await rm(temp,{force:true});}
 }};
}

export async function recommendations(workspace){
 const hints=new Map();
 if(!workspace)return hints;
 const checks=[['.git','github'],['supabase','supabase'],['vercel.json','vercel'],['.vercel','vercel'],
  ['playwright.config.ts','playwright'],['playwright.config.js','playwright'],['package.json','context7'],
  ['netlify.toml','netlify'],['wrangler.toml','cloudflare'],['wrangler.jsonc','cloudflare']];
 for(const [file,key] of checks){
  try{
   const stat=await lstat(join(workspace,file));
   if(stat.isFile()||stat.isDirectory())hints.set(key,file);
  }catch{}
 }
 return hints;
}
