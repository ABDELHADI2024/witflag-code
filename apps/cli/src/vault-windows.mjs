import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {credentialName,validCredential} from './credentials.mjs';
const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$r = [Console]::In.ReadToEnd() | ConvertFrom-Json
if ($r.provider -notin @('openai','anthropic','gemini','mistral','deepseek','groq','openrouter','together','fireworks','xai','nvidia','302ai','abacus','abliteratedllm','above','adaption','adzuki','agentrouter','agnes','ai-router','aiand','aigrow','aimlapi','ainetcafe','aipg','aistupidlevel','aixy','aki-io','alibaba','alibaba-cn','alibaba-coding-plan','alibaba-coding-plan-cn','alibaba-token-plan','alibaba-token-plan-cn','ambient','amd','amd-tokenlab','anonrouter','anyapi','apiko','arcee','augure','auriko','autarcho','bailing','baseten','bee','berget','blueclaw','bothub','boundless','bumo','byteplus','cedarllm','cheapaimodel','cheapest-token','cheapllm','chutes','claudinio','cline-pass','cloudcode','cloudferro-sherlock','commandcode','confidential-ai','coralbricks','cortecs','crossmodel','crusoe','daoxe','digitalocean','dinference','dothoosh','doubleword','drun','ebcloud','echo','edenai','empiriolabs','engy','entrim','evroc','ezkielyna','fastrouter','fiftyx','fortytwo','frequency','friendli','frogbot','gisoo','gmicloud','gnani','graphn','greenpt','helicone','hetzner','hopper','hostinger-router','hpc-ai','huawei-maas','hubris','huggingface','humain','hyper','impossibl','inception','inceptron','inco','inferall','inference','inference-coop','inferenceapis','inferris','infersia','inferx','io-net','isoquant','iteracompute','jalapeno','jiekou','joingonka','jzstoken','keln','kenari','kilo','kimchi','kimi-code-plan-cn','kimi-code-plan-global','kitani','klavo','klokintegration','korouter','kosmik','kuae-cloud-coding-plan','kunavo','liquid','lithosai','llmgateway','llmtr','logits','longcat','lowrouter','lucidquery','lyceum','mallard','meganova','melious','meragpt','mixlayer','moark','modal','model-oracle-ai','modelis','modelscope','modular','moneo','moonshotai','moonshotai-cn','morph','munito','munito-eu','nan','nano-gpt','nearai','nebius','neuralwatt','nodecode','nokeep','nova','novita-ai','oathbreaker','obscurify','oci','ofox','ollama-cloud','opencode','opencode-go','openreason','opper','orcarouter','outerlabs','ovhcloud','paraloncloud','pareto','pendra','phala','phase','pioneer','poe','poolside','powerspring','primalabs','prime','proxystacks','qihang-ai','qiniu-ai','reflection','refuseless','regolo-ai','requesty','respan','routing-run','ruapi','runcrate','sagg','sakana','sambanova','sandbase','sarvam','saygm','scaleway','scnet-token-plan','scx-ai','sensenova','siliconflow','siliconflow-cn','sokkan','sparrowcodes','stackit','standardcompute','steadyrouter','stepfun','stepfun-ai','stepfun-ai-step-plan','stepfun-step-plan','stepping-stone','subq','superbot-gg','synthetic','synthorai','teamorouter','teapot-router','tencent-coding-plan','tencent-token-plan','tencent-token-plan-intl','tencent-tokenhub','tensorx','tenstorrent','the-grid-ai','therouter','tinfoil','toapis','tokengo','tokenharbor','tokenify','tokenlab','tokenrouter','tokenwatt','trustedrouter','trustedtokens','umans-ai','unbiased','uncensuredai','unorouter','unrestricted','uplinkswitch','upstage','vancine','verda','vispark','volcengine','volcengine-coding-plan','vultr','wafer.ai','wallaby','wally','wandb','watt','xiaomi','xiaomi-token-plan-ams','xiaomi-token-plan-cn','xiaomi-token-plan-sgp','xpersona','xxapi','zai','zai-coding-plan','zeldoc','zenifra','zenmux','zerogpu','zhipuai','zhipuai-coding-plan','zro','cerebras','cohere','perplexity')) { throw 'Invalid provider' }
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
 return {async get(provider){credentialName(provider);const localAppData=process.env.LOCALAPPDATA;if(localAppData&&!existsSync(join(localAppData,'WitflagCLI',provider+'.dpapi')))return null;const result=await run('get',provider);return result?Buffer.from(result,'base64').toString('utf8'):null;},async set(provider,secret){if(!validCredential(secret))throw Error('Invalid credential');await run('set',provider,secret);},async delete(provider){await run('delete',provider);}};
}
