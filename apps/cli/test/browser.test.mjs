import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectPage} from '../src/browser.mjs';
test('browser inspection limits origin and closes session',async()=>{
 let closed=false;
 const result=await inspectPage('https://example.com/',{open:async(policy,authorize)=>{
  assert.deepEqual(policy.allowedOrigins,['https://example.com']);
  assert.equal(await authorize({kind:'navigate',url:'https://other.example/'},'human'),false);
  return {act:async(a,actor)=>assert.equal(await authorize(a,actor),true),text:async()=> 'example',errorSummary:()=>[],close:async()=>{closed=true;}};
 }});
 assert.equal(result.text,'example');assert.equal(closed,true);
 await assert.rejects(inspectPage('file:///etc/passwd'));
});
