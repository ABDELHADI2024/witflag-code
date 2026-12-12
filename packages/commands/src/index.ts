export interface Command {name:string;description:string;source:string;permission:string}
export class CommandRegistry{
 private entries=new Map<string,{meta:Command;handler:(args:string,signal:AbortSignal)=>Promise<unknown>}>();
 register(meta:Command,handler:(args:string,signal:AbortSignal)=>Promise<unknown>){
  if(!/^\/[a-z][a-z0-9-]{0,63}$/.test(meta.name)||this.entries.has(meta.name)||!meta.description.trim()||!meta.source.trim()||!meta.permission.trim())throw Error("Invalid or duplicate command");
  this.entries.set(meta.name,{meta:{...meta},handler});
 }
 search(prefix:string):Command[]{return [...this.entries.values()].map(x=>x.meta).filter(x=>x.name.startsWith(prefix.toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name)).map(x=>({...x}));}
 removeSource(source:string){for(const [name,entry] of this.entries)if(entry.meta.source===source)this.entries.delete(name);}
 async execute(input:string,authorize:(meta:Command,args:string)=>Promise<boolean>,signal:AbortSignal){
  if(input.length>16000)throw Error("Command too long");
  const match=/^(\/[a-z][a-z0-9-]{0,63})(?:\s+([\s\S]*))?$/.exec(input.trim());
  if(!match)throw Error("Invalid command");
  const entry=this.entries.get(match[1]);if(!entry)throw Error("Unknown command");
  const args=match[2]??"";signal.throwIfAborted();
  if(!await authorize({...entry.meta},args)||this.entries.get(match[1])!==entry)throw Error("Command denied or removed");
  signal.throwIfAborted();return entry.handler(args,signal);
 }
}
