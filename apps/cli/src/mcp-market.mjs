import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
import {lstat,mkdir,readFile,rename,writeFile,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

export const cards={
 github:['GH','Code','Review pull requests, repositories and issues'],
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

const version='0.0.87';
const root=()=>join(homedir(),'.witflag');
export function playwrightProfile(base=root()){
 const cwd=join(base,'servers','playwright-'+version);
 return {command:process.execPath,cwd,args:[join(cwd,'node_modules','@playwright','mcp','cli.js'),'--isolated'],timeout:30000};
}
export async function installed(profile){
 try{
  const entry=profile.args[0];
  const manifest=JSON.parse(await readFile(join(dirname(entry),'package.json'),'utf8'));
  return manifest.name==='@playwright/mcp'&&manifest.version===version&&(await lstat(entry)).isFile();
 }catch{return false;}
}
export async function installPlaywright(profile,signal,run=promisify(execFile)){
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
   '--registry=https://registry.npmjs.org/','@playwright/mcp@'+version],{env,cwd:stage,signal,timeout:120000,windowsHide:true});
  signal.throwIfAborted();
  if(!await installed({args:[join(stage,'node_modules','@playwright','mcp','cli.js')]}))throw Error('Incomplete installation');
  await rename(stage,profile.cwd);
 }finally{await rm(stage,{recursive:true,force:true});}
}

// Save only the exact approved preset destinations. No commands, tokens or registry entries.
export function preferences(base=root()){
 const path=join(base,'mcp-startup.json');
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
