import type {Gateway} from "../../gateway/src/index.ts";
export interface Command {id:string;executable:string;args:readonly string[];timeoutMs:number}
export interface TerminalResult {exitCode:number|null;stdout:string;stderr:string;timedOut:boolean}
export interface TerminalHost {run(command:Command,signal:AbortSignal):Promise<TerminalResult>}
export class TerminalEngine{
 private commands=new Map<string,Command>();
 private busy=false;
 register(input:Command){
  const c=structuredClone(input);
  if(!/^[a-z][a-z0-9-]{0,63}$/.test(c.id)||this.commands.has(c.id)||this.commands.size>=64||!c.executable.trim()||c.executable.includes("\0")||!Array.isArray(c.args)||c.args.length>32||c.args.some(a=>typeof a!=="string"||a.length>2048||a.includes("\0"))||!Number.isSafeInteger(c.timeoutMs)||c.timeoutMs<100||c.timeoutMs>120000)throw Error("Invalid command");
  this.commands.set(c.id,c);
 }
 async execute(id:string,actor:string,gateway:Gateway,host:TerminalHost,signal:AbortSignal){
  const c=this.commands.get(id);if(!c||this.busy)throw Error("Unknown command or terminal busy");
  this.busy=true;
  try{return await gateway.execute({actor,toolId:"native.terminal."+id,request:{capability:"terminal.execute",target:id},costMicros:0},async(_,signal)=>{
   signal.throwIfAborted();
   const result=await host.run(structuredClone(c),signal);
   if(typeof result.stdout!=="string"||typeof result.stderr!=="string"||Buffer.byteLength(result.stdout)+Buffer.byteLength(result.stderr)>262144||typeof result.timedOut!=="boolean"||!(result.exitCode===null||Number.isSafeInteger(result.exitCode)))throw Error("Invalid terminal result");
   return {...result};
  },signal);}finally{this.busy=false;}
 }
}
