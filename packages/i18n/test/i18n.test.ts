import {test} from "node:test";
import assert from "node:assert/strict";
import {t, isRTL, formatDate, formatNumber, formatCurrency, supportedLocales} from "../src/index.ts";

test("t() fallback, vars, plural",()=>{
  const msgs={en:{greet:"Hello {name}",items:{other:"{count} items",one:"{count} item"}},fr:{greet:"Bonjour {name}"}};
  assert.equal(t(msgs,"en","greet",{name:"Bob"}),"Hello Bob");
  assert.equal(t(msgs,"fr","greet",{name:"Bob"}),"Bonjour Bob");
  assert.equal(t(msgs,"en","items",{count:1},1),"1 item");
  assert.equal(t(msgs,"en","items",{count:3},3),"3 items");
  assert.equal(t(msgs,"de","missing.key"),"missing.key");
});

test("RTL detection and locale formats",()=>{
  assert.ok(isRTL("ar-SA"));
  assert.ok(isRTL("he"));
  assert.ok(!isRTL("en-US"));
  assert.match(formatNumber(1234567,"en-US"),/1,234,567/);
  assert.match(formatCurrency(9.5,"en-US","USD"),/\$/);
  assert.ok(formatDate(Date.now(),"en-US").length>0);
  assert.ok(supportedLocales.includes("fr"));
});
