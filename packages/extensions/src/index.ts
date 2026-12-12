import {createHash} from "node:crypto";
export interface Skill {name:string;description:string;instructions:string;source:string;sha256:string}
export function loadSkill(raw:string,source:string):Skill{
 if(typeof raw!=="string"||Buffer.byteLength(raw)>128*1024||!source.trim())throw Error("Invalid skill");
 const normalized=raw.replace(/\r\n/g,"\n");
 const match=/^---\n([\s\S]*?)\n---\n([\s\S]+)$/.exec(normalized);
 if(!match)throw Error("Missing skill frontmatter");
 const fields=new Map<string,string>();
 for(const line of match[1].split("\n")){
  const field=/^(name|description): ([^\n]+)$/.exec(line);
  if(!field||fields.has(field[1]))throw Error("Unsupported skill metadata");
  fields.set(field[1],field[2].trim());
 }
 const name=fields.get("name")??"",description=fields.get("description")??"";
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)||name.length>64||!description||description.length>1024||!match[2].trim())throw Error("Invalid skill metadata");
 return {name,description,instructions:match[2],source,sha256:createHash("sha256").update(raw).digest("hex")};
}
export interface Tool {id:string;source:string;description:string;permission:string}
type Entry={meta:Tool;validate:(input:unknown)=>boolean;invoke:(input:unknown,signal:AbortSignal)=>Promise<unknown>};
export class ToolRegistry{
 private entries=new Map<string,Entry>();
 register(meta:Tool,validate:Entry["validate"],invoke:Entry["invoke"]){
  if(!/^[a-z][a-z0-9_.-]{0,127}$/.test(meta.id)||this.entries.has(meta.id)||![meta.source,meta.description,meta.permission].every(s=>s.trim()))throw Error("Invalid tool");
  this.entries.set(meta.id,{meta:{...meta},validate,invoke});
 }
 list():Tool[]{return [...this.entries.values()].map(e=>({...e.meta}));}
 disable(source:string){for(const [id,e] of this.entries)if(e.meta.source===source)this.entries.delete(id);}
 async call(id:string,input:unknown,authorize:(tool:Tool,input:unknown)=>Promise<boolean>,signal:AbortSignal){
  signal.throwIfAborted();const e=this.entries.get(id);if(!e)throw Error("Unknown tool");
  const snapshot=structuredClone(input);if(!e.validate(structuredClone(snapshot)))throw Error("Invalid arguments");
  if(!await authorize({...e.meta},structuredClone(snapshot))||this.entries.get(id)!==e)throw Error("Tool denied or disabled");
  signal.throwIfAborted();return e.invoke(snapshot,signal);
 }
}
