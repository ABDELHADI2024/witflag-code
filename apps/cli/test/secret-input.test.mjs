import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough,Writable} from 'node:stream';
import {readSecret} from '../src/secret-input.mjs';
function fixture(){
 const input=new PassThrough();input.isTTY=true;input.isRaw=false;input.setRawMode=v=>{input.isRaw=v;};
 let printed='';const output=new Writable({write(chunk,enc,cb){printed+=chunk.toString();cb();}});output.isTTY=true;
 return {input,output,printed:()=>printed};
}
test('hidden credential input restores terminal and never echoes key',async()=>{
 const f=fixture();const pending=readSecret(f.input,f.output);assert.equal(f.input.isRaw,true);
 f.input.write('probe-secret\r');assert.equal(await pending,'probe-secret');assert.equal(f.input.isRaw,false);assert.ok(!f.printed().includes('probe-secret'));
});
test('credential cancellation restores terminal',async()=>{
 const f=fixture();const pending=readSecret(f.input,f.output);f.input.write('\x03');await assert.rejects(pending,/cancelled/);assert.equal(f.input.isRaw,false);
});
test('noninteractive credential input is refused',async()=>{await assert.rejects(readSecret(new PassThrough(),new PassThrough()),/Interactive terminal/);});
