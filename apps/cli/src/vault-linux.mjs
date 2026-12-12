import {spawn} from 'node:child_process';
import {credentialName,validCredential} from './credentials.mjs';
export function linuxVault(){
 if(process.platform!=='linux')throw Error('Linux vault unavailable');
 async function run(action,provider,secret){
  credentialName(provider);
  const args=[action,...(action==='store'?['--label=WITFLAG CLI '+provider]:[]),'application','witflag-cli','provider',provider];
  return new Promise((resolve,reject)=>{
   const child=spawn('/usr/bin/secret-tool',args,{shell:false,stdio:['pipe','pipe','ignore']});
   let output='',overflow=false;
   const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Credential vault timeout'));},15000);
   child.stdout.setEncoding('utf8');
   child.stdout.on('data',chunk=>{if(output.length+chunk.length>16384){overflow=true;child.kill('SIGKILL');}else output+=chunk;});
   child.stdin.on('error',()=>{});
   child.once('error',()=>{clearTimeout(timer);reject(Error('Credential vault unavailable'));});
   child.once('close',code=>{clearTimeout(timer);if(overflow||code!==0){reject(Error('Credential vault operation failed'));return;}resolve(output.replace(/\r?\n$/,''));});
   child.stdin.end(secret===undefined?undefined:secret);
  });
 }
 return {
  async get(provider){const value=await run('lookup',provider);return value||null;},
  async set(provider,secret){if(!validCredential(secret))throw Error('Invalid credential');await run('store',provider,secret);},
  async delete(provider){await run('clear',provider);}
 };
}
