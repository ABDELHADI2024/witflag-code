import {test} from "node:test";
import assert from "node:assert/strict";
import {checkContrast, checkImageAlts, checkHeadingOrder, evaluateA11y} from "../src/index.ts";

test("contrast ratio computes correctly",()=>{
  assert.ok(checkContrast("#000000","#ffffff")>20);
  assert.ok(checkContrast("#777777","#777777")<1.1);
});

test("image alt and heading order checks",()=>{
  assert.equal(checkImageAlts([{src:"a.png",alt:"ok"},{src:"b.png"}]).length,1);
  assert.equal(checkHeadingOrder([1,2,4]).length,1);
  assert.equal(checkHeadingOrder([1,2,3]).length,0);
});

test("evaluateA11y score drops with errors",()=>{
  const good=evaluateA11y({contrastFg:"#000",contrastBg:"#fff",images:[],headings:[1,2]});
  const bad=evaluateA11y({contrastFg:"#777",contrastBg:"#777",images:[{src:"x.png"}],headings:[1,3]});
  assert.ok(bad.score<good.score);
});
