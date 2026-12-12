import {createHash} from "node:crypto";
import type {ToolRegistry} from "../../extensions/src/index.ts";
import type {CommandRegistry} from "../../commands/src/index.ts";
export interface Manifest {id:string;version:string;permissions:readonly string[];sha256:string}
type RecordEntry={manifest:Manifest;enabled:boolean;bytes:Uint8Array};
export class PluginManager{
 private records=new Map<string,RecordEntry>();
 private tools:ToolRegistry;private commands:CommandRegistry;
 constructor(tools:ToolRegistry,commands:CommandRegistry){this.tools=tools;this.commands=commands;}
 install(manifest:Manifest,bytes:Uint8Array){
  const m=structuredClone(manifest);
  if(!/^[a-z][a-z0-9-]{0,63}$/.test(m.id)||!/^\d+\.\d+\.\d+$/.test(m.version)||this.records.has(m.id)||!Array.isArray(m.permissions)||m.permissions.length>64||m.permissions.some(p=>typeof p!=="string"||!p.trim()||p.length>128)||bytes.byteLength>5*1024*1024)throw Error("Invalid plugin");
  const copy=Uint8Array.from(bytes);
  if(createHash("sha256").update(copy).digest("hex")!==m.sha256)throw Error("Integrity mismatch");
  this.records.set(m.id,{manifest:m,enabled:false,bytes:copy});
 }
 list(){return [...this.records.values()].map(e=>({manifest:structuredClone(e.manifest),enabled:e.enabled}));}
 async enable(id:string,authorize:(manifest:Manifest)=>Promise<boolean>){
  const e=this.records.get(id);if(!e)throw Error("Unknown plugin");
  if(!await authorize(structuredClone(e.manifest))||this.records.get(id)!==e)throw Error("Activation denied");
  e.enabled=true;
 }
 disable(id:string){
  const e=this.records.get(id);if(!e)throw Error("Unknown plugin");
  this.records.set(id,{...e,enabled:false});
  this.tools.disable("plugin."+id);this.commands.removeSource("plugin."+id);
 }
 uninstall(id:string){this.disable(id);this.records.delete(id);}
}
