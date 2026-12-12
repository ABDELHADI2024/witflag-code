import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable,Writable} from 'node:stream';
import {chat,clean} from '../src/chat.mjs';
test('TUI status and safe output',async()=>{
 let output='';
 await chat({provider:'openai',model:'test',tui:true,input:Readable.from(['/status\nhello\n/exit\n']),output:new Writable({write(c,e,cb){output+=c.toString();cb();}}),request:async r=>r.onText('\x1b[31mhello')});
 assert.match(output,/Turns: 0/);
 assert.ok(!output.includes('\x1b'));
 assert.equal(clean('\x1bhello'),'hello');
});
