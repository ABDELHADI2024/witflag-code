import {open,lstat,mkdir,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {homedir} from 'node:os';
import {providerCatalog} from './provider-catalog.mjs';
const providers=new Set(Object.keys(providerCatalog));
export function validateConfig(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid CLI configuration');
 const out={};
 for(const [key,v] of Object.entries(value)){
  if(key==='provider'&&providers.has(v))out.provider=v;
  else if(key==='model'&&typeof v==='string'&&/^[A-Za-z0-9._:/-]{1,256}$/.test(v))out.model=v;
  else throw Error('Unsupported CLI configuration field or value');
 }
 return out;
}
async function readConfig(path){
 let st;try{st=await lstat(path);}catch(e){if(e.code==='ENOENT')return {};throw e;}
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>16384)throw Error('Unsafe configuration file');
 const fd=await open(path,'r');
 try{
 const current=await fd.stat();
 if(current.dev!==st.dev||current.ino!==st.ino||current.size!==st.size||!current.isFile()||current.nlink!==1)throw Error('Configuration changed');
 const buffer=Buffer.alloc(st.size+1);
 const {bytesRead}=await fd.read(buffer,0,buffer.length,0);
 if(bytesRead!==st.size)throw Error('Configuration changed');
 return validateConfig(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,bytesRead))));
 }finally{await fd.close();}
}
export async function loadConfig({home=homedir(),workspace,overrides={}}={}){
 const global=await readConfig(join(home,'.witflag','config.json'));
 const local=workspace?await readConfig(join(workspace,'.witflag.json')):{};
 const config = {};
 for (const layer of [global, local, validateConfig(overrides)]) {
   if (layer.provider && config.provider && layer.provider !== config.provider) {
     delete config.model;
   }
   Object.assign(config, layer);
 }
 return config;
}

export async function saveModel(provider,model,{home=homedir()}={}){
 const config=validateConfig({provider,model});
 const dir=join(home,'.witflag'),target=join(dir,'config.json');
 await mkdir(dir,{mode:0o700,recursive:true});
 const st=await lstat(dir);
 if(!st.isDirectory()||st.isSymbolicLink())throw Error('Unsafe configuration directory');
 await readConfig(target);
 const temp=join(dir,'.config-'+randomUUID()+'.tmp');
 const fd=await open(temp,'wx',0o600);
 try{
  try{await fd.writeFile(JSON.stringify(config,null,2)+'\n');await fd.sync();}finally{await fd.close();}
  await rename(temp,target);
 }finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
 return config;
}
