import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable,Writable} from 'node:stream';
import {chat} from '../src/chat.mjs';
test('command history excludes prompts and supports clear and exit aliases',async()=>{
 let out='';
 await chat({provider:'openai',model:'test',input:Readable.from(['/s\nprivate prompt\n/history\n/history-clear\n/history\n/q\n']),output:new Writable({write(c,e,cb){out+=c.toString();cb();}}),request:async()=>{}});
 assert.match(out,/1\. \/status/);assert.match(out,/Command history cleared/);assert.ok(!out.includes('private prompt'));
});
