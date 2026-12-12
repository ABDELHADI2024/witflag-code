import {createHash} from "node:crypto";
import {browserScope,canRequestBrowserAction} from "./session-contract.ts";
import type {BrowserScope,BrowserState,BrowserMode} from "./session-contract.ts";
type Current={scope:BrowserScope;tabId:string;generation:number;state:BrowserState;mode:BrowserMode;sha256:string};
type Intent={ref:string;sha256:string;kind:"click"|"fill"|"check"|"uncheck"|"select";value?:string};
export function prepareInteraction(current:Current,payload:string,input:Intent,actor:"human"|"agent",authorize:(request:{current:Current;intent:Intent;actor:"human"|"agent"})=>boolean){
 const c=structuredClone(current),i={ref:input.ref,sha256:input.sha256,kind:input.kind,value:input.value};
 if(!canRequestBrowserAction(c.state,c.mode,actor,true)||typeof payload!=="string"||Buffer.byteLength(payload)>65536||createHash("sha256").update(payload).digest("hex")!==c.sha256||i.sha256!==c.sha256)throw Error("Observation denied");
 const p=JSON.parse(payload);
 if(JSON.stringify(browserScope(p.scope))!==JSON.stringify(browserScope(c.scope))||p.tabId!==c.tabId||p.generation!==c.generation||p.trust!=="untrusted"||!Array.isArray(p.elements)||p.elements.length>256||typeof i.ref!=="string"||!/^e[1-9][0-9]{0,2}$/.test(i.ref))throw Error("Stale observation");
 const matches=p.elements.filter((e:{ref:string})=>e.ref===i.ref);
 const e=matches[0];
 if(matches.length!==1||e.visible!==true||e.enabled!==true)throw Error("Element unavailable");
 const roles={click:["button","link"],fill:["textbox"],check:["checkbox","radio"],uncheck:["checkbox"],select:["combobox"]};
 if(!Object.hasOwn(roles,i.kind)||!roles[i.kind].includes(e.role))throw Error("Incompatible action");
 if(i.kind==="fill"||i.kind==="select"){if(typeof i.value!=="string"||Buffer.byteLength(i.value)>4096)throw Error("Invalid value");}else if(i.value!==undefined)throw Error("Unexpected value");
 const request={current:c,intent:i,actor};
 if(authorize(structuredClone(request))!==true)throw Error("Action denied");
 return {...request,executed:false as const};
}
