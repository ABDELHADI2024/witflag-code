import {BrowserRegistry} from "./session-registry.ts";
import {domSnapshot} from "./dom-snapshot.ts";
import type {DomCandidate} from "./dom-snapshot.ts";
import {prepareInteraction} from "./interaction.ts";
import {browserRequestAllowed} from "./network-guard.ts";
import type {BrowserScope} from "./session-contract.ts";
import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy} from "../../policy/src/index.ts";
// Synthetic preview only. No browser or execution port.
export function previewBrowser(registry:BrowserRegistry,scope:BrowserScope,candidates:readonly DomCandidate[],generation:number,request:{url:string;method:string;redirected:boolean;intent:Parameters<typeof prepareInteraction>[2];actor:"human"|"agent"},policy:Policy,authorize:Parameters<typeof prepareInteraction>[4]){
 const session=registry.inspect(scope);
 if(session.state!=="ready"||session.mode==="autonomous"||!session.activeTab)throw Error("Preview unavailable");
 if(!browserRequestAllowed(request.url,request.method,policy,request.redirected)||!evaluatePolicy({capability:"browser.interact",target:request.url},policy).allowed)throw Error("Policy denied");
 const observation=domSnapshot(session.scope,session.activeTab,generation,candidates);
 const proposal=prepareInteraction({scope:session.scope,tabId:session.activeTab,generation,state:session.state,mode:session.mode,sha256:observation.sha256},observation.payload,request.intent,request.actor,authorize);
 const latest=registry.inspect(scope);
 if(JSON.stringify(latest)!==JSON.stringify(session))throw Error("Session changed");
 return {observation,proposal,live:false as const};
}
