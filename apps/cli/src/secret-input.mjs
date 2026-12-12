import {validCredential} from './credentials.mjs';
export async function readSecret(input=process.stdin,output=process.stderr){
 if(!input.isTTY||!output.isTTY||typeof input.setRawMode!=='function')throw Error('Interactive terminal required');
 const wasRaw=input.isRaw,wasPaused=input.isPaused();
 return new Promise((resolve,reject)=>{
 let secret='',finished=false;
 const finish=(error)=>{
  if(finished)return;finished=true;
  input.removeListener('data',data);input.removeListener('error',fail);input.removeListener('end',end);
  process.removeListener('SIGINT',cancel);
  try{input.setRawMode(Boolean(wasRaw));if(wasPaused)input.pause();output.write('\n');}catch{error=Error('Terminal restoration failed');}
  if(error)reject(error);else if(!validCredential(secret))reject(Error('Invalid credential'));else resolve(secret);
 };
 const cancel=()=>finish(Error('Credential input cancelled'));
 const fail=()=>finish(Error('Credential input failed'));
 const end=()=>finish(Error('Credential input ended'));
 const data=chunk=>{
  for(const ch of chunk.toString('utf8')){
   if(ch==='\x03'||ch==='\x04'||ch==='\x1b'){cancel();return;}
   if(ch==='\r'||ch==='\n'){finish();return;}
   if(ch==='\x7f'||ch==='\b'){secret=secret.slice(0,-1);continue;}
   if(!/^[!-~]$/.test(ch)||secret.length>=8192){finish(Error('Invalid credential input'));return;}
   secret+=ch;
  }
 };
 try{output.write('API key (hidden): ');input.setRawMode(true);input.on('data',data);input.once('error',fail);input.once('end',end);process.once('SIGINT',cancel);input.resume();}catch{fail();}
 });
}
