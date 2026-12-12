import {createArtifact} from "../../artifacts/src/index.ts";
import type {BrowserSession} from "../../browser/src/index.ts";
export async function captureBrowserEvidence(session:Pick<BrowserSession,"screenshot">,scope:{revision:string;taskId:string},authorize:()=>Promise<boolean>,signal:AbortSignal){
 const {revision,taskId}=scope;
 if(!revision.trim()||!taskId.trim())throw Error("Invalid evidence scope");
 signal.throwIfAborted();if(!await authorize())throw Error("Capture denied");signal.throwIfAborted();
 const png=await session.screenshot();signal.throwIfAborted();
 return createArtifact({revision,taskId,kind:"screenshot",tool:"playwright",data:png});
}
