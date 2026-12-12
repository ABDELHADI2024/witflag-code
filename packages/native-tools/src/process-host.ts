import {spawn} from "node:child_process";
import {isAbsolute} from "node:path";
import type {Command,TerminalHost,TerminalResult} from "./terminal.ts";
export interface ManagedProcessHost extends TerminalHost{close():Promise<void>}
export function createProcessHost(cwd:string,profiles:readonly Command[],environment:Record<string,string>):ManagedProcessHost{
 if(!isAbsolute(cwd)||profiles.length>64)throw Error("Invalid process configuration");
 const allowed=new Map<string,Command>();
 for(const p of profiles){if(!isAbsolute(p.executable)||/\.(bat|cmd|ps1)$/i.test(p.executable)||allowed.has(p.id))throw Error("Invalid executable profile");allowed.set(p.id,structuredClone(p));}
 const env={...environment},active=new Map<any,Promise<void>>(),terminating=new Map<any,Promise<void>>();
  let closePromise:Promise<void>|undefined,closed=false;
  const terminationDeadlineMs=5000;
  const waitForClose=(child:any):Promise<void>=>{
   if(child.exitCode!==null||child.signalCode!==null)return Promise.resolve();
   return new Promise<void>((resolve,reject)=>{
    const onClose=()=>{clearTimeout(timer);resolve();};
    const timer=setTimeout(()=>{child.removeListener("close",onClose);reject(Error("Process termination deadline exceeded"));},terminationDeadlineMs);
    child.once("close",onClose);
   });
  };
  const forceKill=(child:any):void=>{try{if(process.platform==="win32"){const killer=spawn("taskkill",["/pid",String(child.pid),"/T","/F"],{windowsHide:true,shell:false,stdio:"ignore"});const fallback=()=>{try{child.kill("SIGKILL");}catch{}};killer.once("error",fallback);killer.once("exit",code=>{if(code!==0)fallback();});}else{process.kill(-child.pid,"SIGKILL");}}catch{try{child.kill("SIGKILL")}catch{}}};
  const stop=(child:any):Promise<void>=>{
   if(!active.has(child))return Promise.resolve();
   const existing=terminating.get(child);if(existing)return existing;
   const closedEvent=active.get(child);if(!closedEvent)return Promise.resolve();
   const terminate=(async()=>{
    if(child.pid!=null&&(child.exitCode===null&&child.signalCode===null)){
     forceKill(child);
    }
    try{await waitForClose(child);}catch{
     forceKill(child);
     await waitForClose(child);
    }
   })().finally(()=>terminating.delete(child));
   terminating.set(child,terminate);
   return terminate;
  };
 const host:ManagedProcessHost={
  async run(command,signal){
   if(closed)throw Error("Process host is closed");
   const c=structuredClone(command),p=allowed.get(c.id);
   if(!p||p.executable!==c.executable||p.timeoutMs!==c.timeoutMs||JSON.stringify(p.args)!==JSON.stringify(c.args)||!Number.isSafeInteger(c.timeoutMs)||c.timeoutMs<100||c.timeoutMs>120000)throw Error("Process profile denied");
   signal.throwIfAborted();
   return new Promise<TerminalResult>((resolve,reject)=>{
    const child=spawn(c.executable,[...c.args],{cwd,env,shell:false,windowsHide:true,detached:process.platform!=="win32",stdio:["ignore","pipe","pipe"]});
    let closeResolve!:()=>void;
    const closedEvent=new Promise<void>(resolve=>{closeResolve=resolve;});
    active.set(child,closedEvent);
    const out:Buffer[]=[],err:Buffer[]=[];let bytes=0,timedOut=false,overflow=false,aborted=false,settled=false;
    const abort=()=>{aborted=true;void stop(child).catch(()=>{if(!settled){settled=true;cleanup();reject(Error("Process termination could not be verified"));}});};
    const timer=setTimeout(()=>{timedOut=true;void stop(child).catch(()=>{if(!settled){settled=true;cleanup();reject(Error("Process termination could not be verified"));}});},c.timeoutMs);
    const cleanup=()=>{clearTimeout(timer);signal.removeEventListener("abort",abort);};
    const collect=(target:Buffer[],chunk:Buffer)=>{if(overflow)return;bytes+=chunk.length;if(bytes>262144){overflow=true;void stop(child).catch(()=>{if(!settled){settled=true;cleanup();reject(Error("Process termination could not be verified"));}});return;}target.push(chunk);};
    child.stdout.on("data",(chunk:Buffer)=>collect(out,chunk));child.stderr.on("data",(chunk:Buffer)=>collect(err,chunk));
    child.once("error",()=>{if(settled)return;settled=true;cleanup();reject(Error("Process launch or termination failed"));});
    child.once("close",(code:number|null)=>{active.delete(child);closeResolve();if(settled)return;settled=true;cleanup();if(aborted||closed||overflow){reject(Error(aborted||closed?"Process aborted":"Output limit exceeded"));return;}resolve({exitCode:code,stdout:Buffer.concat(out).toString("utf8"),stderr:Buffer.concat(err).toString("utf8"),timedOut});});
    signal.addEventListener("abort",abort,{once:true});if(signal.aborted)abort();
   });
  },
  close:()=>closePromise??=(async()=>{closed=true;const results=await Promise.allSettled(Array.from(active.keys(),child=>stop(child)));if(results.some(r=>r.status==="rejected"))throw Error("Process host shutdown incomplete");})()
 };
 return host;
}