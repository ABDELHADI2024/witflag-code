import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTerminalStream} from '../src/tui-stream.mjs';
test('fragmented Markdown lines preserve text without injected controls',()=>{
 let out='';const r=createTerminalStream(s=>out+=s);
 r.push('# Ti');r.push('tle\n\x1b[31mtext');r.flush();
 assert.equal(out,'# Title\n[31mtext');
});
test('color mode highlights heading and fenced code',()=>{
 let out='';const r=createTerminalStream(s=>out+=s,{color:true});
 r.push('# Title\n```js\nconst x=1;\n```\n');r.flush();
 assert.ok(out.includes('\x1b[1m# Title\x1b[0m'));assert.ok(out.includes('\x1b[36mconst x=1;\x1b[0m'));
});
