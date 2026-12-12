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
files.sort();
if(!files.length)throw Error("No tests discovered");
if(process.argv.length===3&&process.argv[2]==="--list"){console.log(JSON.stringify(files.map(f=>f.slice(root.length).replace(/^[/\\\\]/,"").replaceAll("\\\\","/")),null,2));process.exit(0);}
if(process.argv.length!==2)throw Error("Unknown test runner argument");
const result=spawnSync(process.execPath,["--experimental-strip-types","--test",...files],{cwd:root,stdio:"inherit",shell:false});
if(result.error)throw result.error;
process.exitCode=result.status??1;
