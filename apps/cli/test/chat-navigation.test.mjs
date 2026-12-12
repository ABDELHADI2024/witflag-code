import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable,Writable} from 'node:stream';
import {chat} from '../src/chat.mjs';
test('chat navigates providers and models without inference',async()=>{
 let output='',calls=0;
 await chat({provider:'ollama',model:'local:latest',input:Readable.from(['/providers\n/models\n/provider openrouter vendor/model\n/status\n/exit\n']),output:new Writable({write(chunk,enc,cb){output+=chunk.toString();cb();}}),discover:async(provider)=>{assert.equal(provider,'ollama');calls++;return {models:['local:latest'],partial:false};},request:async()=>{throw Error('Unexpected inference');}});
 assert.equal(calls,1);assert.match(output,/lmstudio/);assert.match(output,/local:latest/);assert.match(output,/"model":"vendor\/model"/);
});
