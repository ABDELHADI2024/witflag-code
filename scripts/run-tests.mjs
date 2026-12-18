import {readdirSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
const root=fileURLToPath(new URL("../",import.meta.url));
const packages=join(root,"packages");
const files=[];
for(const pkg of readdirSync(packages,{withFileTypes:true})){
 if(!pkg.isDirectory())continue;
 const dir=join(packages,pkg.name,"test");
 let entries;
 try{entries=readdirSync(dir,{withFileTypes:true});}catch(e){if(e.code==="ENOENT")continue;throw e;}
 for(const entry of entries)if(entry.isFile()&&entry.name.endsWith(".test.ts"))files.push(join(dir,entry.name));
}
// CLI tests (apps/cli/test/*.test.mjs) must run from the root runner too;
// previously they only ran via the CI workspace job, so a local `npm test`
// could be green while the CLI suite was broken.
const cliTestDir=join(root,"apps","cli","test");
for(const entry of readdirSync(cliTestDir,{withFileTypes:true}))if(entry.isFile()&&entry.name.endsWith(".test.mjs"))files.push(join(cliTestDir,entry.name));
// Desktop tests (apps/desktop/test/*.test.mjs): IPC contract matrix and the
// task/agent store logic (Mission 07). Discovered here so `npm test` covers
// them alongside the CLI and package suites.
const desktopTestDir=join(root,"apps","desktop","test");
for(const entry of readdirSync(desktopTestDir,{withFileTypes:true}))if(entry.isFile()&&entry.name.endsWith(".test.mjs"))files.push(join(desktopTestDir,entry.name));
files.sort();
if(!files.length)throw Error("No tests discovered");
if(process.argv.length===3&&process.argv[2]==="--list"){console.log(JSON.stringify(files.map(f=>f.slice(root.length).replace(/^[/\\\\]/,"").replaceAll("\\\\","/")),null,2));process.exit(0);}
if(process.argv.length!==2)throw Error("Unknown test runner argument");
const result=spawnSync(process.execPath,["--experimental-strip-types","--test",...files],{cwd:root,stdio:"inherit",shell:false});
if(result.error)throw result.error;
process.exitCode=result.status??1;
