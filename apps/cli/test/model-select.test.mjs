import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectModel,chooseModel} from '../src/model-select.mjs';
test('selectModel accepts only valid one-based indices',()=>{
 assert.equal(selectModel(['a','vendor/b'],'2'),'vendor/b');
 for(const input of ['0','3','-1','1.5','x',''])assert.throws(()=>selectModel(['a','b'],input),/Invalid/);
});
test('selection refuses noninteractive input',async()=>{await assert.rejects(chooseModel('openai',{input:{isTTY:false}}),/Interactive terminal/);});
