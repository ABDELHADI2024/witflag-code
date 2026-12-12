import {providerCatalog} from './provider-catalog.mjs';
import {resolveCredential} from './credentials.mjs';
import {lazyVault} from './vault.mjs';
export async function listModels(provider,{env=process.env,vault=lazyVault,transport=fetch,signal}={}){
 if(!Object.hasOwn(providerCatalog,provider))throw Error('Unsupported provider');
 const p=providerCatalog[provider];
 const url=new URL(p.adapter==='gemini'?p.endpoint+'/models':p.adapter==='anthropic'?p.endpoint.replace(/\/messages$/,'/models'):p.endpoint.replace(/\/chat\/completions$/,'/models'));
 const key=p.credential===null?undefined:await resolveCredential(provider,{env,vault});
 const headers={Accept:'application/json',...(p.adapter==='gemini'?{'x-goog-api-key':key}:p.adapter==='anthropic'?{'x-api-key':key,'anthropic-version':'2023-06-01'}:key?{Authorization:'Bearer '+key}:{})};
 const timeout=AbortSignal.timeout(15000);
 const all=new Set(),seen=new Set();let totalBytes=0;
 for(let page=0;page<10;page++){
 const response=await transport(new URL(url),{headers,redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout});
 if(!response.ok){await response.body?.cancel();throw Error('Model discovery HTTP '+response.status);}
 if(!response.body)throw Error('Missing model response');
 const reader=response.body.getReader();let bytes=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;totalBytes+=value.byteLength;if(bytes>2097152||totalBytes>8388608)throw Error('Model response too large');chunks.push(Buffer.from(value));}}finally{await reader.cancel();reader.releaseLock();}
 const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
 const data=p.adapter==='gemini'?result.models:result.data;
 if(!Array.isArray(data)||data.length>10000)throw Error('Invalid model response');
 const ids=data.filter(m=>p.adapter!=='gemini'||m?.supportedGenerationMethods?.includes('generateContent')).map(m=>p.adapter==='gemini'?m?.name?.replace(/^models\//,''):m?.id).filter(id=>typeof id==='string'&&/^[A-Za-z0-9._:/-]{1,256}$/.test(id));
 for(const id of ids)all.add(id);
 const partial=Boolean(result.has_more||result.next||result.nextPageToken);
 if(!partial)return {models:[...all].sort(),partial:false};
 const cursor=p.adapter==='gemini'?result.nextPageToken:p.adapter==='anthropic'?result.last_id:null;
 if(typeof cursor!=='string'||!cursor||cursor.length>2048||seen.has(cursor)||all.size>10000)break;
 seen.add(cursor);url.searchParams.set(p.adapter==='gemini'?'pageToken':'after_id',cursor);
 }
 return {models:[...all].sort(),partial:true};
}
