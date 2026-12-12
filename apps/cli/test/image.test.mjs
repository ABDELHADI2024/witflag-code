import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadImage} from '../src/image.mjs';
import {ask} from '../src/ask.mjs';
test('image loader rejects unsupported and oversized files',async()=>{
 const root=await mkdtemp(join(tmpdir(),'witflag-image-'));
 try{
 const path=join(root,'image.png');
 await writeFile(path,Buffer.alloc(20));await assert.rejects(loadImage(path),/Unsupported/);
 await writeFile(path,Buffer.alloc(2097153));await assert.rejects(loadImage(path),/Invalid image/);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 await writeFile(path,png);
 const image=await loadImage(path);assert.equal(image.mediaType,'image/png');assert.equal(image.data,png.toString('base64'));
 let body;
 await ask({provider:'openai',model:'test',prompt:'describe',images:[image],env:{OPENAI_API_KEY:'test'},signal:AbortSignal.timeout(5000),transport:async(_url,opts)=>{
 body=JSON.parse(opts.body);return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
 }});
 assert.equal(body.messages[0].content[1].image_url.url,'data:image/png;base64,'+image.data);
 }finally{await rm(root,{recursive:true,force:true});}
});
