import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Mission 07 (M07-ELECTRON-001/002): launch through the shared helper so the
// desktop path is always resolve()-normalized. A trailing separator in the
// app argument corrupts the Win32 command line and the Electron handshake
// never completes on Windows.
import { launchDesktop, closeDesktop } from "./launch-helper.mjs";
const root=await mkdtemp(join(tmpdir(),"witflag-ui-"));
const fixture=join(root,"fixture"),profile=join(root,"profile"),out=process.env.WITFLAG_EVIDENCE_DIR||join(root,"evidence");
await mkdir(fixture);await mkdir(profile);await mkdir(out);
const marker="WITFLAG_SYNTHETIC_UI_123";
await writeFile(join(fixture,"sample.txt"),marker);
const results=[],errors=[];
let app;
try{
 app=await launchDesktop({userDataDir:profile,timeout:30000});
 const page=await app.firstWindow({timeout:20000});
 page.setDefaultTimeout(10000);
 page.on("pageerror",()=>errors.push("renderer exception"));
 const nav=name=>page.locator("nav").getByRole("button",{name,exact:true});
 async function check(name,fn){try{await fn();results.push({name,status:"PASS"});}catch(error){results.push({name,status:"FAIL",reason:error instanceof Error?error.message:"unknown"});}}
 await check("desktop shell",async()=>{await page.getByText("WITFLAG CODE",{exact:true}).waitFor();await page.getByRole("button",{name:"Open workspace",exact:true}).waitFor();await page.screenshot({path:join(out,"shell.png"),timeout:10000});});
 // Test-process-only dialog substitution. Real IPC and workspace host remain in use.
 await check("workspace fixture and editor",async()=>{
 await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});dialog.showMessageBox=async()=>({response:1});},fixture);
 await page.getByRole("button",{name:"Open workspace",exact:true}).click();
 await page.locator("aside").getByRole("button",{name:"sample.txt",exact:true}).click();
 await page.locator(".editor .view-lines").getByText(marker,{exact:true}).waitFor();
 await page.screenshot({path:join(out,"editor.png"),timeout:10000});
 });
 await check("local edit draft",async()=>{
  await page.getByRole("button",{name:"Edit local draft",exact:true}).click();
  await page.getByRole("textbox",{name:"Draft content"}).fill("synthetic draft");
  await page.getByRole("button",{name:"Compare with original"}).click();
  await page.getByRole("heading",{name:"Proposed",exact:true}).waitFor();
  const saveButton=page.getByRole("button",{name:"Save to disk"});
  assert.equal(await saveButton.isDisabled(),false);
  await saveButton.click();
  try {
   await page.getByRole("button",{name:"Edit local draft",exact:true}).waitFor();
   assert.equal(await readFile(join(fixture,"sample.txt"),"utf8"),"synthetic draft");
  } catch(error) {
   try {
    const draft=page.locator(".edit-draft");
    const diagnostics={
     draftVisible:await draft.isVisible(),
     alerts:await draft.getByRole("alert").allTextContents(),
     statuses:await draft.getByRole("status").allTextContents(),
     saveDisabled:await saveButton.isDisabled({timeout:1000}).catch(()=>null),
     diskContent:await readFile(join(fixture,"sample.txt"),"utf8").catch(()=>null)
    };
    console.error("MM-002 SAVE DIAGNOSTICS:",JSON.stringify(diagnostics));
    await page.screenshot({path:join(out,"save-failure.png"),timeout:5000});
   } catch(diagnosticError) {
    console.error("Save diagnostic collection failed:",String(diagnosticError));
   }
   throw error;
  }
 });
 await check("search",async()=>{await nav("Search").click();await page.getByRole("textbox",{name:"Search query"}).fill("synthetic draft");await page.locator(".center").getByRole("button",{name:"Search",exact:true}).click();await page.getByRole("button",{name:"sample.txt:1",exact:true}).waitFor();await page.screenshot({path:join(out,"search.png"),timeout:10000});});
 await check("mission invalid input",async()=>{await nav("Mission Control").click();await page.getByRole("textbox",{name:"Mission plan JSON"}).fill("{invalid");await page.getByRole("button",{name:"Validate and save plan"}).click();await page.getByRole("alert").filter({hasText:"Invalid plan or SQLite save failed"}).waitFor();await page.screenshot({path:join(out,"mission.png"),timeout:10000});});
 await check("mission plan survives workspace reopen",async()=>{const plan={projectId:"p",missionId:"smoke-mission",revision:1,goal:"Persist smoke mission",tasks:[{id:"task-1",title:"Synthetic mission",role:"executor",risk:"routine",state:"pending",resources:[],dependencies:[],acceptance:["saved"]}]};await page.getByRole("textbox",{name:"Mission plan JSON"}).fill(JSON.stringify(plan));await page.getByRole("button",{name:"Validate and save plan"}).click();await page.getByRole("status").filter({hasText:"Mission plan saved to workspace SQLite"}).waitFor();await nav("Editor").click();await nav("Mission Control").click();await page.getByRole("status").filter({hasText:"Restored planned state"}).waitFor();await page.getByText("Persist smoke mission",{exact:true}).waitFor();await page.getByText("State: pending",{exact:true}).waitFor();});
 await check("extensions catalog",async()=>{await nav("Extensions").click();await page.getByRole("status").filter({hasText:/^[1-9][0-9]* entries$/}).waitFor();await page.screenshot({path:join(out,"extensions.png"),timeout:10000});});
 await check("agent studio drafts",async()=>{await nav("Agent Studio").click();const studio=page.locator(".agent-studio");await studio.getByRole("status").filter({hasText:"32 profiles"}).waitFor();const labels=studio.locator("label");await labels.nth(0).locator("select").selectOption("tester");await labels.nth(1).locator("select").selectOption("unit");await labels.nth(2).locator("input").fill("synthetic");await labels.nth(3).locator("input").fill("fixture");await studio.getByRole("button",{name:"Add draft"}).click();await studio.getByText("tester / unit",{exact:true}).waitFor();assert.equal(await studio.getByRole("button",{name:"Start",exact:true}).isDisabled(),true);await page.screenshot({path:join(out,"agents.png"),timeout:10000});await studio.getByRole("button",{name:/Remove draft/}).click();await studio.getByRole("heading",{name:"Draft agents (0)",exact:true}).waitFor();});
 await check("memory center persistence",async()=>{await nav("Memory Center").click();const m=page.locator(".memory-center");await m.getByRole("status").filter({hasText:"No live records loaded"}).waitFor();await m.getByRole("button",{name:"Refresh",exact:true}).click();await m.getByRole("status").filter({hasText:"0 persistent records"}).waitFor();await page.screenshot({path:join(out,"memory.png"),timeout:10000});});
 await check("browser preview safety",async()=>{await nav("Browser").click();const b=page.locator(".browser-preview");await b.getByRole("status").filter({hasText:/^No live browser connected$/}).waitFor();assert.equal(await b.getByLabel("Browser address").isDisabled(),true);for(const name of ["Navigate","New tab","Capture screenshot","Pause","Stop"])assert.equal(await b.getByRole("button",{name,exact:true}).isDisabled(),true);await b.getByRole("button",{name:"DOM",exact:true}).click();await b.getByRole("heading",{name:"DOM inspector",exact:true}).waitFor();await b.getByRole("button",{name:"Security",exact:true}).click();await b.getByText("Autonomous operation blocked: redirect, DNS and network containment are not verified.",{exact:true}).waitFor();await page.screenshot({path:join(out,"browser.png"),timeout:10000});});
 await check("saved fixture content",async()=>assert.equal(await readFile(join(fixture,"sample.txt"),"utf8"),"synthetic draft"));
 results.push({name:"renderer exceptions",status:errors.length?"FAIL":"PASS",count:errors.length});
}catch(error){results.push({name:"launch or harness",status:"FAIL",reason:error instanceof Error?error.message:"unknown"});}
finally{await closeDesktop(app);await writeFile(join(out,"results.json"),JSON.stringify({results,limitations:["native picker and approval dialog substituted","no live agents","no full security test","external writers can still race after the final identity check"]},null,2));console.log("Smoke results:",JSON.stringify(results));console.log("Local evidence directory:",out);process.exitCode=results.some(r=>r.status==="FAIL")?1:0;}
