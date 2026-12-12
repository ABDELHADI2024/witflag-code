import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable,Writable} from 'node:stream';
import {chat} from '../src/chat.mjs';
test('chat drops oversized old pairs before request',async()=>{
 let received;
 const history=[{role:'user',content:'x'.repeat(1100000)},{role:'assistant',content:'old'},{role:'user',content:'recent'},{role:'assistant',content:'answer'}];
 await chat({provider:'openai',model:'mock',input:Readable.from(['goal\n/exit\n']),output:new Writable({write(c,e,cb){cb();}}),session:{load:()=>history,save:()=>{}},request:async r=>{received=r.history;r.onText('done');}});
 assert.deepEqual(received,history.slice(-2));
});
