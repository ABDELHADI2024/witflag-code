import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderStatus} from '../src/tui-status.mjs';
test('status renders context without terminal control characters',()=>{
 const result=renderStatus({provider:'ollama',model:'\x1b[31mprobe',turns:2});
 assert.ok(result.includes('Provider: ollama'));assert.ok(result.includes('Turns: 2'));assert.ok(!result.includes('\x1b'));
});
