import {retrieveMemory} from "../../context/src/memory-retrieval.ts";
import {compressMemory} from "../../context/src/memory-compression.ts";
import {memoryScope} from "../../context/src/memory.ts";
import type {MemoryRecord} from "../../context/src/memory.ts";
type Request=Parameters<typeof retrieveMemory>[0];
type Owner=Pick<Request,"workspaceId"|"missionId"|"agentId">;
type Stores={individual:{list(owner:Owner,revision:string):MemoryRecord[]};shared:{list(owner:Owner,revision:string):MemoryRecord[]};project:{list(workspace:string,revision:string,limit:number):MemoryRecord[]}};
export function previewMemory(request:Request,stores:Stores,authorizeSession:(owner:Owner)=>boolean,authorizeRecord:Parameters<typeof retrieveMemory>[2]){
 const q=structuredClone(request);
 const scope=memoryScope({visibility:"agent",workspaceId:q.workspaceId,missionId:q.missionId,agentId:q.agentId});
 const owner={workspaceId:q.workspaceId,missionId:q.missionId,agentId:q.agentId};
 if(!Number.isSafeInteger(q.maxBytes)||q.maxBytes<256||q.maxBytes>65536)throw Error("Invalid preview budget");
 if(authorizeSession(structuredClone(owner))!==true)throw Error("Memory session denied");
 const sources=[{scope,records:stores.individual.list({...owner},q.revision)},{scope:memoryScope({visibility:"mission",workspaceId:q.workspaceId,missionId:q.missionId}),records:stores.shared.list({...owner},q.revision)},{scope:memoryScope({visibility:"project",workspaceId:q.workspaceId}),records:stores.project.list(q.workspaceId,q.revision,256)}];
 const retrieved=retrieveMemory(q,sources,authorizeRecord);
 const compressed=compressMemory(retrieved.records,scope,q.revision,q.maxBytes);
 return {...compressed,retrieved:retrieved.records.length,projectPageMayBeIncomplete:sources[2].records.length===256,transmitted:false as const};
}
