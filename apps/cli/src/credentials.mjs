import {providerCatalog} from './provider-catalog.mjs';
const names=Object.freeze(Object.fromEntries(Object.entries(providerCatalog).filter(([,p])=>p.credential).map(([id,p])=>[id,p.credential])));
export function credentialName(provider){
 if(!Object.hasOwn(names,provider))throw Error('Unsupported provider');
 return names[provider];
}
export function validCredential(value){
 return typeof value==='string'&&value.length<=8192&&value.trim()===value&&value.length>0&&!/[\x00-\x20\x7f]/.test(value);
}
export async function resolveCredential(provider,{env=process.env,vault}={}){
 const name=credentialName(provider);
 const supplied=env[name];
 if(supplied!==undefined&&supplied!==''){
  if(!validCredential(supplied))throw Error('Invalid credential in '+name);
  return supplied;
 }
 let stored;
 try{stored=await vault?.get(provider);}
 catch{throw Error('Set '+name+' in your environment; secure credential vault unavailable');}
 if(stored!==undefined&&stored!==null){
  if(!validCredential(stored))throw Error('Invalid stored credential');
  return stored;
 }
 throw Error('Set '+name+' in your environment or configure a secure credential vault');
}
export async function credentialStatus({env=process.env,vault}={}){
 return Promise.all(Object.keys(names).map(async provider=>{
  const value=env[names[provider]];
  if(value!==undefined&&value!=='')return {provider,source:'environment',configured:validCredential(value)};
  try{return {provider,source:vault?'vault':'none',configured:validCredential(await vault?.get(provider))};}
  catch{return {provider,source:'vault',configured:false,unavailable:true};}
 }));
}
