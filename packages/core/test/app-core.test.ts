import {test} from "node:test";
import assert from "node:assert/strict";

const store=new Map<string,string>();
(globalThis as any).localStorage={
  getItem:(k:string)=>store.has(k)?store.get(k)!:null,
  setItem:(k:string,v:string)=>{store.set(k,String(v));},
  removeItem:(k:string)=>{store.delete(k);},
};
const classSet=new Set<string>();
function makeClassList(){return{
  toggle:(c:string,f?:boolean)=>{if(f===true){classSet.add(c);}else if(f===false){classSet.delete(c);}else{classSet.has(c)?classSet.delete(c):classSet.add(c);}return classSet.has(c);},
  contains:(c:string)=>classSet.has(c),
  add:(c:string)=>{classSet.add(c);},
  remove:(c:string)=>{classSet.delete(c);},
};}
(globalThis as any).document={
  createElement:()=>({dataset:{},style:{},classList:makeClassList()}),
  documentElement:{dataset:{},style:{},classList:makeClassList()},
};
import {EventBus, NotificationCenter, loadSettings, saveSettings, defaultSettings, defaultShortcuts, matchShortcut, applyAccessibility} from "../../../apps/desktop/src/app-core.ts";

test("EventBus dispatches typed events and supports wildcard",()=>{
  const bus=new EventBus();
  const seen:string[]=[];
  bus.on("view",e=>{if(e.type==="view")seen.push(e.view);});
  bus.on("*",e=>seen.push("*"+e.type));
  bus.emit({type:"view",view:"Editor"});
  bus.emit({type:"notify",level:"info",message:"hi"});
  assert.deepEqual(seen,["Editor","*view","*notify"]);
});

test("EventBus unsubscribe stops delivery",()=>{
  const bus=new EventBus();
  let n=0;
  const off=bus.on("view",()=>{n++;});
  bus.emit({type:"view",view:"A"});
  off();
  bus.emit({type:"view",view:"B"});
  assert.equal(n,1);
});

test("NotificationCenter push/dismiss/subscribe",()=>{
  const nc=new NotificationCenter();
  const snapshots:number[]=[];
  nc.subscribe(items=>snapshots.push(items.length));
  const id=nc.push("info","hello");
  assert.equal(nc.list().length,1);
  assert.equal(nc.list()[0].id,id);
  nc.dismiss(id);
  assert.equal(nc.list().length,0);
  assert.ok(snapshots.includes(1));
});

test("settings persist and merge with defaults",()=>{
  const key="witflag-settings-v1";
  localStorage.setItem(key,JSON.stringify({theme:"light",fontSize:18}));
  const s=loadSettings();
  assert.equal(s.theme,"light");
  assert.equal(s.fontSize,18);
  assert.equal(s.tabSize,defaultSettings.tabSize);
  saveSettings({...defaultSettings,theme:"dark"});
  assert.equal(loadSettings().theme,"dark");
  localStorage.removeItem(key);
});

test("matchShortcut matches modifiers",()=>{
  const e={key:"p",ctrlKey:true,shiftKey:false,altKey:false,metaKey:false} as KeyboardEvent;
  const sc=matchShortcut(defaultShortcuts,e);
  assert.equal(sc?.action,"quick-open");
  const e2={key:"p",ctrlKey:false,shiftKey:false,altKey:false,metaKey:false} as KeyboardEvent;
  assert.equal(matchShortcut(defaultShortcuts,e2),undefined);
});

test("applyAccessibility sets theme and classes",()=>{
  const root=document.createElement("div");
  applyAccessibility({...defaultSettings,theme:"light",accessibility:{highContrast:true,reducedMotion:true,fontScale:1.5}},root);
  assert.equal(root.dataset.theme,"light");
  assert.ok(root.classList.contains("high-contrast"));
  assert.ok(root.classList.contains("reduced-motion"));
  assert.match(root.style.fontSize,/^21/);
});
