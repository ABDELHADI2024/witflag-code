export type BrowserScope={workspaceId:string;missionId:string;sessionId:string};
export type BrowserMode="manual"|"assisted"|"autonomous";
export type BrowserState="created"|"ready"|"paused"|"closed";
export function browserScope(input:BrowserScope):BrowserScope{
 const s={workspaceId:input.workspaceId,missionId:input.missionId,sessionId:input.sessionId};
 if(Object.values(s).some(v=>typeof v!=="string"||!/^[A-Za-z0-9_.-]{1,128}$/.test(v)))throw Error("Invalid browser scope");
 return s;
}
export function browserTransition(state:BrowserState,next:BrowserState):BrowserState{
 const allowed:Record<BrowserState,readonly BrowserState[]>={created:["ready","closed"],ready:["paused","closed"],paused:["ready","closed"],closed:[]};
 if(!Object.hasOwn(allowed,state)||!allowed[state].includes(next))throw Error("Invalid browser transition");
 return next;
}
export function canRequestBrowserAction(state:BrowserState,mode:BrowserMode,actor:"human"|"agent",approved:boolean):boolean{
 return state==="ready"&&approved===true&&["manual","assisted","autonomous"].includes(mode)&&(actor==="human"||(actor==="agent"&&mode!=="manual"));
}
