import {spawn} from 'node:child_process';
import {join,isAbsolute} from 'node:path';
import {credentialName,validCredential} from './credentials.mjs';
const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$r = [Console]::In.ReadToEnd() | ConvertFrom-Json
if ($r.provider -notin @('openai','anthropic','gemini','mistral','deepseek','groq','openrouter','together','fireworks','xai','nvidia')) { throw 'Invalid provider' }
$dir = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'WitflagCLI'
$file = Join-Path $dir ($r.provider + '.dpapi')
if ($r.action -eq 'get') {
 if (Test-Path -LiteralPath $file) {
  $bytes = [IO.File]::ReadAllBytes($file)
  if ($bytes.Length -gt 65536) { throw 'Invalid vault file' }
  $plain = [Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
  [Console]::Write([Convert]::ToBase64String($plain))
 }
} elseif ($r.action -eq 'set') {
 [IO.Directory]::CreateDirectory($dir) | Out-Null
 $plain = [Convert]::FromBase64String($r.secret)
 $encrypted = [Security.Cryptography.ProtectedData]::Protect($plain,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
  $temp = Join-Path $dir ([Guid]::NewGuid().ToString() + '.tmp')
  $backup = Join-Path $dir ([Guid]::NewGuid().ToString() + '.bak')
  try {
   [IO.File]::WriteAllBytes($temp,$encrypted)
   if ([IO.File]::Exists($file)) { [IO.File]::Replace($temp,$file,$backup); [IO.File]::Delete($backup) } else { [IO.File]::Move($temp,$file) }
  } finally { if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }; if ([IO.File]::Exists($backup)) { [IO.File]::Delete($backup) } }
} elseif ($r.action -eq 'delete') { [IO.File]::Delete($file) } else { throw 'Invalid action' }
`;
export function windowsVault(){
 if(process.platform!=='win32')throw Error('Windows vault unavailable');
 const root=process.env.SystemRoot;
 if(!root||!isAbsolute(root))throw Error('Windows system directory unavailable');
 const executable=join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
 async function run(action,provider,secret){
  credentialName(provider);
  return new Promise((resolve,reject)=>{
   const child=spawn(executable,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']});
   let output='',overflow=false;
   const timer=setTimeout(()=>{child.kill();reject(Error('Credential vault timeout'));},15000);
   child.stdout.setEncoding('utf8');
   child.stdout.on('data',chunk=>{if(output.length+chunk.length>16384){overflow=true;child.kill();}else output+=chunk;});
   child.stdin.on('error',()=>{});
   child.once('error',()=>{clearTimeout(timer);reject(Error('Credential vault unavailable'));});
   child.once('close',code=>{clearTimeout(timer);if(overflow||code!==0)reject(Error('Credential vault operation failed'));else resolve(output.trim());});
   child.stdin.end(JSON.stringify({action,provider,secret:secret===undefined?undefined:Buffer.from(secret,'utf8').toString('base64')}));
  });
 }
 return {async get(provider){const result=await run('get',provider);return result?Buffer.from(result,'base64').toString('utf8'):null;},async set(provider,secret){if(!validCredential(secret))throw Error('Invalid credential');await run('set',provider,secret);},async delete(provider){await run('delete',provider);}};
}
