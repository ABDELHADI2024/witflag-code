import {browserScope} from "./session-contract.ts";
import type {BrowserScope} from "./session-contract.ts";
type Event={kind:"console";level:"error"|"warning"|"info"|"other"}|{kind:"pageerror"}|{kind:"response";status:number;durationMs:number|null}|{kind:"requestfailed"};
export class BrowserMonitor{
 #scope:BrowserScope;
 #events:Event[]=[];
 #dropped=0;
 constructor(scope:BrowserScope){this.#scope=browserScope(scope);}
 record(input:Event){
  let e:Event;
  switch(input.kind){
   case "console":if(!["error","warning","info","other"].includes(input.level))throw Error("Invalid level");e={kind:"console",level:input.level};break;
   case "pageerror":e={kind:"pageerror"};break;
   case "requestfailed":e={kind:"requestfailed"};break;
   case "response":if(!Number.isInteger(input.status)||input.status<100||input.status>599||(input.durationMs!==null&&(!Number.isFinite(input.durationMs)||input.durationMs<0||input.durationMs>86400000)))throw Error("Invalid response");e={kind:"response",status:input.status,durationMs:input.durationMs};break;
   default:throw Error("Invalid event");
  }
  if(this.#events.length===512){this.#events.shift();this.#dropped=Math.min(Number.MAX_SAFE_INTEGER,this.#dropped+1);}
  this.#events.push(e);
 }
 snapshot(scope:BrowserScope){
  if(JSON.stringify(browserScope(scope))!==JSON.stringify(this.#scope))throw Error("Scope denied");
  const events=structuredClone(this.#events);
  return {scope:browserScope(this.#scope),events,dropped:this.#dropped,complete:false as const,trust:"untrusted" as const,summary:{pageErrors:events.filter(e=>e.kind==="pageerror").length,consoleErrors:events.filter(e=>e.kind==="console"&&e.level==="error").length,httpErrors:events.filter(e=>e.kind==="response"&&e.status>=400).length,failedRequests:events.filter(e=>e.kind==="requestfailed").length}};
 }
}
