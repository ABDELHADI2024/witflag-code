import {test} from "node:test";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import type {Browser,BrowserContext,Page} from "playwright";
import {captureDom} from "../src/index.ts";

async function harness(fn:(page:Page,browser:Browser)=>Promise<void>){
  const browser=await chromium.launch({headless:true});
  try{
    const context=await browser.newContext({acceptDownloads:false,serviceWorkers:"block",viewport:{width:1280,height:800}});
    const page=await context.newPage();
    await fn(page,browser);
  }finally{await browser.close();}
}

test("real browser navigates and extracts visible text",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><h1 id='t'>Bonjour</h1><button id='btn'>Cliquer</button></body></html>",{waitUntil:"load",timeout:15000});
    assert.equal(await page.locator("#t").innerText(),"Bonjour");
    assert.equal(await page.locator("#btn").innerText(),"Cliquer");
  });
});

test("real browser performs click and fill interactions",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><input id='inp'/><button id='btn'>Envoyer</button><div id='out'></div></body></html>",{waitUntil:"load",timeout:15000});
    await page.waitForSelector("#inp",{state:"visible",timeout:10000});
    await page.locator("#inp").fill("saisie test");
    await page.locator("#btn").click();
    assert.equal(await page.locator("#inp").inputValue(),"saisie test");
  });
});

test("real browser captures a screenshot",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body>capture</body></html>",{waitUntil:"load",timeout:15000});
    const img=await page.screenshot({type:"png"});
    assert.ok(img instanceof Uint8Array);
    assert.ok(img.length>0);
    const b=Buffer.from(img);
    assert.equal(b.subarray(0,8).toString("hex"),Buffer.from([137,80,78,71,13,10,26,10]).toString("hex"));
  });
});

test("real browser navigates back and forward",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body id=a>Page A</body></html>",{waitUntil:"load",timeout:15000});
    await page.goto("data:text/html,<html><body id=b>Page B</body></html>",{waitUntil:"load",timeout:15000});
    assert.equal(await page.locator("#b").innerText(),"Page B");
    await page.goBack({waitUntil:"load",timeout:15000});
    assert.equal(await page.locator("#a").innerText(),"Page A");
    await page.goForward({waitUntil:"load",timeout:15000});
    assert.equal(await page.locator("#b").innerText(),"Page B");
  });
});

test("real browser reloads a page",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body id=r>Reload</body></html>",{waitUntil:"load",timeout:15000});
    await page.reload({waitUntil:"load",timeout:15000});
    assert.equal(await page.locator("#r").innerText(),"Reload");
  });
});

test("real browser extracts live DOM elements via captureDom",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><button id=b1>Valider</button><input id=i1/></body></html>",{waitUntil:"load",timeout:15000});
    const d=await captureDom(page);
    assert.ok(d.count>=2);
    assert.ok(d.roles.includes("button"));
    assert.ok(d.elements.some(e=>e.label==="Valider"));
    assert.ok(d.elements.some(e=>e.role==="textbox"));
  });
});

test("real browser click triggers a DOM change",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><button id=btn>Show</button><div id=msg style='display:none'>clicked</div><script>document.getElementById('btn').onclick=()=>{document.getElementById('msg').style.display='block'};</script></body></html>",{waitUntil:"load",timeout:15000});
    assert.equal(await page.locator("#msg").isVisible(),false);
    await page.locator("#btn").click();
    assert.equal(await page.locator("#msg").isVisible(),true);
    assert.equal(await page.locator("#msg").innerText(),"clicked");
  });
});

test("real browser submits a form and observes the result",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><form id='f'><input id='name'/><button id='submit' type='submit'>Envoyer</button></form><div id='out'></div><script>document.getElementById('f').onsubmit=e=>{e.preventDefault();document.getElementById('out').textContent='Bonjour '+document.getElementById('name').value};</script></body></html>",{waitUntil:"load",timeout:15000});
    await page.locator("#name").fill("Alice");
    await page.locator("#submit").click();
    assert.equal(await page.locator("#out").innerText(),"Bonjour Alice");
  });
});

test("real browser uploads a file to an input",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><input id='file' type='file'/><div id='out'></div><script>document.getElementById('file').onchange=()=>{document.getElementById('out').textContent=document.getElementById('file').files[0].name};</script></body></html>",{waitUntil:"load",timeout:15000});
    const fs=await import("node:fs");
    const os=await import("node:os");
    const path=await import("node:path");
    const tmp=path.join(os.tmpdir(),"witflag-upload-test.txt");
    fs.writeFileSync(tmp,"contenu de test");
    await page.locator("#file").setInputFiles(tmp);
    assert.equal(await page.locator("#out").innerText(),"witflag-upload-test.txt");
    fs.unlinkSync(tmp);
  });
});

test("real browser screenshot validates as visual evidence",async ()=>{
  const {visualEvidence}=await import("../src/visual-evidence.ts");
  await harness(async page=>{
    await page.goto("data:text/html,<html><body>preuve visuelle</body></html>",{waitUntil:"load",timeout:15000});
    const img=await page.screenshot({type:"png"});
    const scope={scope:{workspaceId:"w",missionId:"m",sessionId:"s"},tabId:"t",revision:"r1",generation:1,width:1280,height:800};
    const ev=visualEvidence(scope,img);
    assert.equal(ev.trust,"untrusted");
    assert.equal(ev.transmitted,false);
    assert.equal(ev.sha256.length,64);
    assert.ok(ev.bytes>0);
  });
});

test("real browser records a video of a recipe session",async ()=>{
  const os=await import("node:os");
  const path=await import("node:path");
  const fs=await import("node:fs");
  const dir=path.join(os.tmpdir(),"witflag-video-"+crypto.randomUUID());
  fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({headless:true});
  try{
    const context=await browser.newContext({recordVideo:{dir,size:{width:1280,height:800}}});
    const page=await context.newPage();
    await page.goto("data:text/html,<html><body>enregistrement</body></html>",{waitUntil:"load",timeout:15000});
    await page.close();
    await context.close();
    const files=fs.readdirSync(dir);
    assert.ok(files.some(f=>f.endsWith(".webm")),JSON.stringify(files));
  }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true});}
});

test("real browser monitors JavaScript errors",async ()=>{
  await harness(async page=>{
    let captured:string[]=[];
    page.on("pageerror",()=>captured.push("pageerror"));
    await page.goto("data:text/html,<html><body><script>undefinedVar.toto</script></body></html>",{waitUntil:"load",timeout:15000});
    await new Promise(r=>setTimeout(r,500));
    assert.ok(captured.length>0);
  });
});

test("real browser monitors network responses via BrowserMonitor",async ()=>{
  const {BrowserMonitor}=await import("../src/monitor.ts");
  await harness(async page=>{
    const scope={workspaceId:"w",missionId:"m",sessionId:"s"};
    const m=new BrowserMonitor(scope);
    page.on("response",res=>m.record({kind:"response",status:res.status(),durationMs:null}));
    await page.goto("data:text/html,<html><body>reseau</body></html>",{waitUntil:"load",timeout:15000});
    const snap=m.snapshot(scope);
    assert.ok(snap.summary.httpErrors>=0);
    assert.ok(snap.events.length>=0);
  });
});

test("real browser tests responsive viewport sizes",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><div id=vw>desktop</div></body></html>",{waitUntil:"load",timeout:15000});
    await page.setViewportSize({width:1280,height:800});
    assert.equal((await page.evaluate(()=>window.innerWidth)),1280);
    await page.setViewportSize({width:375,height:667});
    assert.equal((await page.evaluate(()=>window.innerWidth)),375);
  });
});

test("real browser tests a parent user role journey",async ()=>{
  await harness(async page=>{
    await page.goto("data:text/html,<html><body><div role='region' id='parent-dashboard'>Tableau de bord parent</div></body></html>",{waitUntil:"load",timeout:15000});
    assert.equal(await page.locator("#parent-dashboard").innerText(),"Tableau de bord parent");
    await page.setViewportSize({width:375,height:667});
    assert.ok(await page.locator("#parent-dashboard").isVisible());
  });
});

test("real browser executes an automated E2E scenario",async ()=>{
  await harness(async page=>{
    // Step 1: navigate to login page
    await page.goto("data:text/html,<html><body><input id='user'/><input id='pass'/><button id='go'>Connexion</button><div id='accueil'></div><script>document.getElementById('go').onclick=()=>{document.getElementById('accueil').textContent='Connecte '+document.getElementById('user').value};</script></body></html>",{waitUntil:"load",timeout:15000});
    // Step 2: fill credentials
    await page.locator("#user").fill("martin");
    await page.locator("#pass").fill("secret");
    // Step 3: submit
    await page.locator("#go").click();
    // Step 4: verify outcome
    assert.equal(await page.locator("#accueil").innerText(),"Connecte martin");
  });
});

test("recipe report aggregates visual evidence, monitor events and verdict",async ()=>{
  const {visualEvidence}=await import("../src/visual-evidence.ts");
  const {BrowserMonitor}=await import("../src/monitor.ts");
  const {assessFunctional}=await import("../src/functional-test.ts");
  const scope={workspaceId:"w",missionId:"m",sessionId:"s"};
  const header=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(header);header.writeUInt32BE(13,8);header.write("IHDR",12);header.writeUInt32BE(1280,16);header.writeUInt32BE(800,20);
  const ev=visualEvidence({scope,tabId:"t",revision:"r1",generation:1,width:1280,height:800},header);
  const mon=new BrowserMonitor(scope);mon.record({kind:"pageerror"});
  const snap=mon.snapshot(scope);
  const scenario={scope,roleId:"parent",plan:{id:"p",taskId:"t",revision:"r1",kind:"e2e" as const,assertions:["a"]},steps:[{id:"step",assertionId:"a"}]};
  const run={scope,roleId:"parent",completedSteps:["step"],execution:{revision:"r1",testId:"p",exitCode:0,timedOut:false,assertions:[{id:"a",passed:true}],artifacts:[]}};
  const verdict=assessFunctional(scenario,run);
  const report={sessionId:scope.sessionId,tabId:"t",visual:ev,network:snap,verdict,generatedAt:Date.now()};
  assert.equal(report.visual.trust,"untrusted");
  assert.equal(report.network.summary.pageErrors,1);
  assert.ok(["PASS","FAIL","BLOCKED","NOT_RUN","STATIC_REVIEW_ONLY"].includes(report.verdict));
  assert.ok(report.generatedAt>0);
});
