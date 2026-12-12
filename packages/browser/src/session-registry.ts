import {browserScope,browserTransition} from "./session-contract.ts";
import type {BrowserScope,BrowserState,BrowserMode} from "./session-contract.ts";
type Tab={id:string;url:string|null;title:string|null;createdAt:number};
type Session={revision:number;scope:BrowserScope;state:BrowserState;mode:BrowserMode;tabs:Tab[];activeTab:string|null};
export type TabInfo={id:string;url:string|null;title:string|null;active:boolean};
export type SessionInfo={sessionId:string;state:BrowserState;mode:BrowserMode;tabs:TabInfo[];activeTab:string|null;revision:number};
export class BrowserRegistry{
 #sessions=new Map<string,Session>();
 #workspace:string;
 #mission:string;
 constructor(workspaceId:string,missionId:string){const s=browserScope({workspaceId,missionId,sessionId:"registry"});this.#workspace=s.workspaceId;this.#mission=s.missionId;}
 #get(scope:BrowserScope){const s=browserScope(scope);if(s.workspaceId!==this.#workspace||s.missionId!==this.#mission)throw Error("Scope denied");const row=this.#sessions.get(s.sessionId);if(!row)throw Error("Unknown session");return row;}
 #tabIndex(r:Session,id:string){const i=r.tabs.findIndex(t=>t.id===id);if(i===-1)throw Error("Unknown tab");return i;}
 create(scope:BrowserScope){const s=browserScope(scope);if(s.workspaceId!==this.#workspace||s.missionId!==this.#mission||this.#sessions.has(s.sessionId)||this.#sessions.size>=32||[...this.#sessions.values()].filter(r=>r.state!=="closed").length>=8)throw Error("Session denied or capacity");this.#sessions.set(s.sessionId,{revision:0,scope:s,state:"created",mode:"manual",tabs:[],activeTab:null});}
 transition(scope:BrowserScope,next:BrowserState){const r=this.#get(scope);const state=browserTransition(r.state,next);this.#bump(r);r.state=state;if(next==="closed"){r.tabs=[];r.activeTab=null;}}
 mode(scope:BrowserScope,mode:BrowserMode){const r=this.#get(scope);if(r.state!=="ready"||!["manual","assisted","autonomous"].includes(mode))throw Error("Mode denied");this.#bump(r);r.mode=mode;}
 openTab(scope:BrowserScope,id:string){const r=this.#get(scope);if(r.state!=="ready"||typeof id!=="string"||!/^[A-Za-z0-9_.-]{1,128}$/.test(id)||r.tabs.some(t=>t.id===id)||r.tabs.length>=8)throw Error("Tab denied");this.#bump(r);const now=Date.now();r.tabs.push({id,url:null,title:null,createdAt:now});r.activeTab=id;}
 selectTab(scope:BrowserScope,id:string){const r=this.#get(scope);if(r.state!=="ready"||!r.tabs.some(t=>t.id===id))throw Error("Tab denied");this.#bump(r);r.activeTab=id;}
 closeTab(scope:BrowserScope,id:string){const r=this.#get(scope);if(r.state!=="ready"||!r.tabs.some(t=>t.id===id))throw Error("Tab denied");this.#bump(r);r.tabs=r.tabs.filter(t=>t.id!==id);if(r.activeTab===id)r.activeTab=r.tabs.at(-1)?.id??null;}
 setTabUrl(scope:BrowserScope,id:string,url:string|null){const r=this.#get(scope);if(r.state!=="ready")throw Error("Tab denied");const t=r.tabs[this.#tabIndex(r,id)];t.url=url&&/^https?:\/\//.test(url)?url:null;this.#bump(r);}
 setTabTitle(scope:BrowserScope,id:string,title:string|null){const r=this.#get(scope);if(r.state!=="ready")throw Error("Tab denied");const t=r.tabs[this.#tabIndex(r,id)];t.title=typeof title==="string"&&title.length<=512?title:null;this.#bump(r);}
 #bump(r:Session){if(r.revision>=Number.MAX_SAFE_INTEGER)throw Error("Revision exhausted");r.revision++;}
 inspect(scope:BrowserScope):Session{return structuredClone(this.#get(scope));}
 listSessions():SessionInfo[]{return [...this.#sessions.entries()].map(([sessionId,r])=>({sessionId,state:r.state,mode:r.mode,tabs:r.tabs.map(t=>({id:t.id,url:t.url,title:t.title,active:t.id===r.activeTab})),activeTab:r.activeTab,revision:r.revision}));}
}
