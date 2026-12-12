import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractSymbols} from '../src/context-symbols.mjs';
test('extracts declaration and static import hints',()=>{
 const r=extractSymbols("import {x} from './x.js';\nexport async function run() {}\nexport class Engine {}\ninterface Config {}");
 assert.deepEqual(r.symbols.map(s=>s.name),['run','Engine','Config']);
 assert.deepEqual(r.imports,[{specifier:'./x.js',line:1}]);
});
test('bounds declaration output',()=>assert.equal(extractSymbols('const x=1;\n'.repeat(501)).truncated,true));
