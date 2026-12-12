import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderDiff} from '../src/diff.mjs';
test('diff preserves changed lines and escapes controls',()=>{
 const out=renderDiff({path:'src/a.js',before:'same\nold\nend',after:'same\nnew\x1b\nend'});
 assert.match(out,/@@ line 2 @@/);assert.ok(out.includes('- "old"'));assert.ok(out.includes('+ "new\\u001b"'));assert.ok(!out.includes('\x1b'));assert.ok(!out.includes('"same"'));
});
test('diff refuses excessive changed lines rather than hiding edits',()=>{
 assert.throws(()=>renderDiff({path:'a',before:'old\n'.repeat(2001),after:'new'}),/Too many/);
});
