import {chromium} from "playwright";
import type {Browser,BrowserContext,Page} from "playwright";
import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy} from "../../policy/src/index.ts";
export type Mode="manual"|"assisted"|"autonomous";
export interface TabInfo{
  id:string;
  title:string;
  url:string;
  page:Page;
}
export async function captureDom(page:Page):Promise<{roles:string[];count:number;elements:{role:string;label:string;visible:boolean;enabled:boolean}[]}>{
  const els=await page.locator("button,[role=button],a,[role=link],input,[role=textbox],[role=checkbox],[role=radio],[role=combobox]").all();
  const out=await Promise.all(els.map(async el=>{
   let role=await el.getAttribute("role");
   if(!role){role=await el.evaluate(e=>{const tag=e.tagName.toLowerCase();const type=e.getAttribute&&e.getAttribute("type");if(tag==="input")return type||"textbox";if(tag==="button")return "button";if(tag==="a")return "link";return tag;}).catch(()=>"other");}
   const label=(await el.evaluate(e=>e.getAttribute("aria-label")||e.textContent?.trim()||"").catch(()=>"")).slice(0,512);
   return {role,label,visible:await el.isVisible().catch(()=>false),enabled:await el.isEnabled().catch(()=>false)};
  }));
  const visible=out.filter(e=>e.visible);
  return {roles:[...new Set(visible.map(e=>e.role))],count:visible.length,elements:visible};
}
export type Action={kind:"navigate";url:string}|{kind:"click";selector:string}|{kind:"dblclick";selector:string}|{kind:"fill";selector:string;value:string}|{kind:"select";selector:string;value:string|string[]}|{kind:"hover";selector:string}|{kind:"press";selector:string;key:string}|{kind:"type";selector:string;text:string}|{kind:"back"}|{kind:"forward"}|{kind:"reload"}|{kind:"stop"}|{kind:"backN";steps:number}|{kind:"forwardN";steps:number}|{kind:"history"}|{kind:"newTab";url?:string}|{kind:"closeTab";tabId:string}|{kind:"switchTab";tabId:string}|{kind:"hover";selector:string}|{kind:"select";selector:string;value:string|string[]}|{kind:"press";selector:string;key:string}|{kind:"type";selector:string;text:string}|{kind:"upload";selector:string;filePath:string}|{kind:"download";selector:string;path:string}|{kind:"dragAndDrop";source:string;target:string}|{kind:"scroll";selector:string;direction:"up"|"down"|"left"|"right";amount?:number}|{kind:"visualAnalyze";selector?:string}|{kind:"videoStart"}|{kind:"videoStop";path:string}|{kind:"networkEvents"}|{kind:"consoleEvents"}|{kind:"responsiveTest";viewports?:Array<{width:number;height:number;name:string}>}|{kind:"roleTest";role:string;actions:Action[]}|{kind:"e2eScenario";name:string;steps:Action[]}|{kind:"setViewport";width:number;height:number}|{kind:"pause"}|{kind:"resume"}|{kind:"pauseN";ms:number}|{kind:"waitForSelector";selector:string;timeout?:number}|{kind:"waitForNavigation";url?:string;timeout?:number};
export function allowedUrl(url:string,policy:Policy):boolean{
  try{const u=new URL(url);return !u.username&&!u.password&&evaluatePolicy({capability:"browser.navigate",target:url},policy).allowed&&evaluatePolicy({capability:"network.request",target:url},policy).allowed;}catch{return false;}
}
export function allowedActor(mode:Mode,actor:"human"|"agent"):boolean{return actor==="human"||actor==="agent"&&(mode==="autonomous"||mode==="assisted");}
export class BrowserSession{
  private mode:Mode="manual";private busy=false;private closed=false;private paused=false;
  private errors:string[]=[];
  private networkEvents:Array<{url:string;method:string;status:number;timestamp:number}>=[];
  private consoleEvents:Array<{type:string;text:string;timestamp:number}>=[];
  private videoRecorder:Record<string,unknown>|null=null;
  private videoPath:string|null=null;
  private isolationId:string=crypto.randomUUID();
  private evidence:Array<{type:string;data:unknown;timestamp:number}>=[];
  private browser:Browser;private context:BrowserContext;private policy:Policy;private authorize:(action:Action,actor:"human"|"agent")=>Promise<boolean>;
  private tabs=new Map<string,TabInfo>();
  private activeTabId:string|null=null;
  private navigationHistory:Array<{url:string;title:string;timestamp:number}>=[];
  private historyIndex:number=-1;
  private constructor(browser:Browser,context:BrowserContext,policy:Policy,authorize:(action:Action,actor:"human"|"agent")=>Promise<boolean>){
   this.browser=browser;this.context=context;this.policy=policy;this.authorize=authorize;
  }
  private async createTab(url:string="about:blank"):Promise<TabInfo>{
   const page=await this.context.newPage();
   page.on("dialog",d=>void d.dismiss().catch(()=>{}));
   const id=crypto.randomUUID();
   const tab={id,title:"New Tab",url,page};
   this.tabs.set(id,tab);
    page.on("pageerror",()=>{if(this.errors.length<100)this.errors.push("pageerror");});
    page.on("console",msg=>{this.consoleEvents.push({type:msg.type(),text:msg.text(),timestamp:Date.now()});if(this.consoleEvents.length>500)this.consoleEvents.shift();});
    page.on("request",req=>{this.networkEvents.push({url:req.url(),method:req.method(),status:0,timestamp:Date.now()});if(this.networkEvents.length>500)this.networkEvents.shift();});
    page.on("response",res=>{const idx=this.networkEvents.findIndex(e=>e.url===res.url()&&e.status===0);if(idx>=0)this.networkEvents[idx].status=res.status();});
    page.on("framenavigated",async()=>{const t=this.tabs.get(id);if(t){t.url=page.url();t.title=await page.title().catch(()=>"");if(this.activeTabId===id){this.addToHistory(page.url(),t.title);}}});
    return tab;
  }
  static async open(policy:Policy,authorize:(action:Action,actor:"human"|"agent")=>Promise<boolean>):Promise<BrowserSession>{
   policy=structuredClone(policy);
   const browser=await chromium.launch({headless:true});
   try{
    const context=await browser.newContext({acceptDownloads:false,serviceWorkers:"block",viewport:{width:1280,height:800}});
    await context.route("**/*",async route=>{const req=route.request();if(!allowedUrl(req.url(),policy)||!["GET","HEAD"].includes(req.method()))await route.abort();else await route.continue();});
    await context.routeWebSocket("**/*",ws=>ws.close());
    const session=new BrowserSession(browser,context,policy,authorize);
    const initial=await session.createTab("about:blank");
    await session.switchTab(initial.id);
    context.on("page",p=>{if(![...session.tabs.values()].some(t=>t.page===p))void p.close().catch(()=>{});});
    return session;
   }catch(e){await browser.close();throw e;}
  }
  getTabs():readonly TabInfo[]{return [...this.tabs.values()];}
  getActiveTab():TabInfo|null{return this.activeTabId?this.tabs.get(this.activeTabId)??null:null;}
  async switchTab(tabId:string):Promise<void>{
   const tab=this.tabs.get(tabId);
   if(!tab)throw Error("Tab not found");
   this.activeTabId=tabId;
   await tab.page.bringToFront();
  }
  async newTab(url:string="about:blank"):Promise<string>{
   const tab=await this.createTab(url);
   await this.switchTab(tab.id);
   return tab.id;
  }
  async closeTab(tabId:string):Promise<void>{
   const tab=this.tabs.get(tabId);
   if(!tab)throw Error("Tab not found");
   if(this.tabs.size<=1)throw Error("Cannot close last tab");
   await tab.page.close().catch(()=>{});
   this.tabs.delete(tabId);
   if(this.activeTabId===tabId){
    const remaining=this.tabs.values().next().value;
    if(remaining)await this.switchTab(remaining.id);
    else this.activeTabId=null;
    }
  }
  private addToHistory(url:string,title:string):void{
   if(this.historyIndex<this.navigationHistory.length-1){
    this.navigationHistory=this.navigationHistory.slice(0,this.historyIndex+1);
   }
   this.navigationHistory.push({url,title,timestamp:Date.now()});
   this.historyIndex=this.navigationHistory.length-1;
  }
  getHistory():ReadonlyArray<{url:string;title:string;timestamp:number}>{
   return [...this.navigationHistory];
  }
  getHistoryIndex():number{return this.historyIndex;}
  async pause():Promise<void>{
   if(this.closed||this.busy)throw Error("Control unavailable");
   this.paused=true;
   const page=this.getActivePage();
   await page.waitForTimeout(100);
  }
  async resume():Promise<void>{
   if(this.closed)throw Error("Control unavailable");
   this.paused=false;
  }
  isPaused():boolean{return this.paused;}
  async stop():Promise<void>{
   if(this.closed||this.busy)throw Error("Control unavailable");
   const page=this.getActivePage();
   await page.evaluate(()=>window.stop());
  }
  async backN(steps:number):Promise<void>{
   if(this.closed||this.busy)throw Error("Control unavailable");
   if(steps<=0)throw Error("Steps must be positive");
   const targetIndex=this.historyIndex-steps;
   if(targetIndex<0)throw Error("Cannot go back that far");
   this.historyIndex=targetIndex;
   const target=this.navigationHistory[targetIndex];
   const page=this.getActivePage();
   await page.goto(target.url,{timeout:15000,waitUntil:"domcontentloaded"});
  }
  async forwardN(steps:number):Promise<void>{
   if(this.closed||this.busy)throw Error("Control unavailable");
   if(steps<=0)throw Error("Steps must be positive");
   const targetIndex=this.historyIndex+steps;
   if(targetIndex>=this.navigationHistory.length)throw Error("Cannot go forward that far");
   this.historyIndex=targetIndex;
   const target=this.navigationHistory[targetIndex];
   const page=this.getActivePage();
   await page.goto(target.url,{timeout:15000,waitUntil:"domcontentloaded"});
  }
  getActivePage():Page{
   const active=this.getActiveTab();
   if(!active)throw Error("No active tab");
   return active.page;
  }
  setMode(mode:Mode):void{if(this.busy||this.closed||!["manual","assisted"].includes(mode))throw Error("Mode change unavailable");this.mode=mode;}
  async act(input:Action,actor:"human"|"agent"):Promise<unknown>{
    const action=structuredClone(input);
    if(this.closed||this.busy||this.paused||!allowedActor(this.mode,actor))throw Error("Control unavailable");
    this.busy=true;
   try{
    if((await this.authorize(structuredClone(action),actor))!==true||this.closed)throw Error("Action denied");
    const page=this.getActivePage();
    if(action.kind==="navigate"){
     if(!allowedUrl(action.url,this.policy))throw Error("Origin denied");
     await page.goto(action.url,{timeout:15000,waitUntil:"domcontentloaded"});
     const tab=this.getActiveTab();if(tab){tab.url=action.url;tab.title=await page.title().catch(()=>"");}
    }else if(action.kind==="newTab"){
     await this.newTab(action.url);
    }else if(action.kind==="closeTab"){
     await this.closeTab(action.tabId);
    }else if(action.kind==="switchTab"){
     await this.switchTab(action.tabId);
    }else if(action.kind==="stop"){
     await page.evaluate(()=>window.stop());
    }else if(action.kind==="backN"){
     await this.backN(action.steps);
    }else if(action.kind==="forwardN"){
     await this.forwardN(action.steps);
    }else if(action.kind==="history"){
     // history action returns history, handled by caller
    }      else if(action.kind==="responsiveTest"){
       const viewports=action.viewports||[{width:1280,height:800,name:"desktop"},{width:768,height:1024,name:"tablet"},{width:375,height:667,name:"mobile"}];
       const results=[];
       for(const vp of viewports){
        await page.setViewportSize({width:vp.width,height:vp.height});
        const shot=await page.screenshot({type:"png",timeout:5000});
        results.push({viewport:vp.name,screenshot:Buffer.from(shot).toString("base64")});
       }
       return {results};
      }else if(action.kind==="roleTest"){
       if(!allowedUrl(this.getActivePage().url(),this.policy)||!evaluatePolicy({capability:"browser.interact"},this.policy).allowed)throw Error("Interaction denied");
       const results=[];
       for(const step of action.actions){
        try{await this.act(step,"agent");results.push({step,ok:true});}catch(e){results.push({step,ok:false,error:String(e)});}
       }
       return {role:action.role,results};
      }else if(action.kind==="e2eScenario"){
       const results=[];
       for(const step of action.steps){
        try{await this.act(step,"agent");results.push({step,ok:true});}catch(e){results.push({step,ok:false,error:String(e)});}
       }
       return {scenario:action.name,results};
       }else if(action.kind==="setViewport"){
        await this.getActivePage().setViewportSize({width:action.width,height:action.height});
       }else if(action.kind==="pause"){
        await this.pause();
       }else if(action.kind==="resume"){
        await this.resume();
       }else if(action.kind==="pauseN"){
        if(this.closed||this.busy)throw Error("Control unavailable");
        this.paused=true;
        await this.getActivePage().waitForTimeout(action.ms);
        this.paused=false;
       }else if(action.kind==="waitForSelector"){
        await this.getActivePage().waitForSelector(action.selector,{timeout:action.timeout||30000});
       }else if(action.kind==="waitForNavigation"){
        await this.getActivePage().waitForLoadState("domcontentloaded",{timeout:action.timeout||30000});
       }else{
      if(!allowedUrl(this.getActivePage().url(),this.policy)||!evaluatePolicy({capability:"browser.interact"},this.policy).allowed)throw Error("Interaction denied");
      if(action.kind==="dragAndDrop"){if(!action.source||!action.target||action.source.length>512||action.target.length>512)throw Error("Invalid selector");await page.locator(action.source).dragTo(page.locator(action.target),{timeout:5000});return;}
      if(!("selector" in action)||!action.selector||action.selector.length>512)throw Error("Invalid selector");
      const locator=page.locator(action.selector);
      if(action.kind==="click")await locator.click({timeout:5000});
      else if(action.kind==="dblclick")await locator.dblclick({timeout:5000});
      else if(action.kind==="fill"){if(action.value.length>10000)throw Error("Input too long");await locator.fill(action.value,{timeout:5000});}
      else if(action.kind==="select")await locator.selectOption(action.value,{timeout:5000});
      else if(action.kind==="hover")await locator.hover({timeout:5000});
      else if(action.kind==="press")await locator.press(action.key,{timeout:5000});
      else if(action.kind==="type"){if(action.text.length>10000)throw Error("Text too long");await locator.type(action.text,{timeout:5000});}
      else if(action.kind==="upload"){const input=page.locator(action.selector);await input.setInputFiles(action.filePath,{timeout:5000});}
      else if(action.kind==="download"){const download=await page.waitForEvent("download",{timeout:30000});const path=action.path||`./downloads/${download.suggestedFilename()}`;await download.saveAs(path);}
      else if(action.kind==="scroll"){const dir=action.direction;const amount=action.amount||300;await page.evaluate(({dir,amt})=>{if(dir==="up")window.scrollBy(0,-amt);else if(dir==="down")window.scrollBy(0,amt);else if(dir==="left")window.scrollBy(-amt,0);else if(dir==="right")window.scrollBy(amt,0);},{dir:action.direction,amt:action.amount||300});}
      else throw Error("Unknown action");
    }
   }finally{this.busy=false;}
  }
  async screenshot():Promise<Uint8Array>{if(this.closed||this.busy||!allowedUrl(this.getActivePage().url(),this.policy))throw Error("Capture unavailable");return this.getActivePage().screenshot({type:"png",timeout:5000});}
  async dom():Promise<{roles:string[];count:number;elements:{role:string;label:string;visible:boolean;enabled:boolean}[]}>{
   if(this.closed||this.busy)throw Error("Extraction unavailable");
   return captureDom(this.getActivePage());
  }
  async text():Promise<string>{if(this.closed||this.busy||!allowedUrl(this.getActivePage().url(),this.policy))throw Error("Extraction unavailable");return (await this.getActivePage().locator("body").innerText({timeout:5000})).slice(0,20000);}
  async visualAnalyze(selector?:string):Promise<{summary:string;elements:{selector:string;role:string;label:string;boundingBox:{x:number;y:number;width:number;height:number}}[]}>{
    if(this.closed||this.busy)throw Error("Extraction unavailable");
    const page=this.getActivePage();
    const target=selector?page.locator(selector):page;
    const elements=await target.locator("button,[role=button],a,[role=link],input,[role=textbox],[role=checkbox],[role=radio],[role=combobox],img,[role=img]").all();
    const out=await Promise.all(elements.map(async el=>{
     const box=await el.boundingBox().catch(()=>null);
     let role=await el.getAttribute("role").catch(()=>null);
     if(!role){role=await el.evaluate(e=>{const tag=e.tagName.toLowerCase();const type=e.getAttribute&&e.getAttribute("type");if(tag==="input")return type||"textbox";if(tag==="button")return "button";if(tag==="a")return "link";if(tag==="img")return "img";return tag;}).catch(()=>"other");}
     const label=(await el.evaluate(e=>e.getAttribute("aria-label")||e.getAttribute("alt")||e.textContent?.trim()||"").catch(()=>"")).slice(0,256);
     return {role,label,boundingBox:box?{x:box.x,y:box.y,width:box.width,height:box.height}:null};
    }));
    const visible=out.flatMap((el,i)=>el.boundingBox?[{selector:`nth(${i})`,role:el.role,label:el.label,boundingBox:el.boundingBox}]:[]);
    return {summary:`Found ${visible.length} visible interactive elements`,elements:visible};
  }
  async videoStart():Promise<void>{
    if(this.closed||this.busy)throw Error("Control unavailable");
    const page=this.getActivePage();
    throw Error("Video recording requires a recording-enabled browser context");
  }
  async videoStop():Promise<string>{
    if(this.closed||this.busy)throw Error("Control unavailable");
    const page=this.getActivePage();
    throw Error("Video recording not enabled");
  }
  getNetworkEvents():ReadonlyArray<{url:string;method:string;status:number;timestamp:number}>{
   return [...this.networkEvents];
  }
  getConsoleEvents():ReadonlyArray<{type:string;text:string;timestamp:number}>{
   return [...this.consoleEvents];
  }
  clearNetworkEvents():void{this.networkEvents=[];}
  clearConsoleEvents():void{this.consoleEvents=[];}
  getIsolationId():string{return this.isolationId;}
  addEvidence(type:string,data:unknown):void{
   this.evidence.push({type,data,timestamp:Date.now()});
  }
  getEvidence():ReadonlyArray<{type:string;data:unknown;timestamp:number}>{
   return [...this.evidence];
  }
  clearEvidence():void{this.evidence=[];}
  generateReport():{sessionId:string;isolationId:string;evidenceCount:number;evidence:Array<{type:string;data:unknown;timestamp:number}>;networkEvents:number;consoleEvents:number;errors:number;historyLength:number}{
   return {
    sessionId:this.activeTabId||"unknown",
    isolationId:this.isolationId,
    evidenceCount:this.evidence.length,
    evidence:[...this.getEvidence()],
    networkEvents:this.networkEvents.length,
    consoleEvents:this.consoleEvents.length,
    errors:this.errors.length,
    historyLength:this.navigationHistory.length
   };
  }
  async runIntegrationTest(scenario:{name:string;steps:Action[]}):Promise<{name:string;passed:boolean;steps:{step:Action;passed:boolean;error?:string}[]}>{
   const results=[];
   for(const step of scenario.steps){
    try{await this.act(step,"agent");results.push({step,passed:true});}catch{results.push({step,passed:false,error:"Action failed"});}
   }
   return {name:scenario.name,passed:results.length>0&&results.every(r=>r.passed),steps:results};
  }
  errorSummary():readonly string[]{return [...this.errors];}
  async close():Promise<void>{if(this.closed)return;this.closed=true;try{await this.context.close();}finally{await this.browser.close();}}
}
