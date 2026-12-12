import {randomUUID} from 'node:crypto';
import {UsageLedger,calculateCostMicros} from '../../../packages/persistence/src/usage.ts';
export function usageRecorder(path,workspaceId,sessionId,rates){
 const ledger=new UsageLedger(path);
 return {record(provider,model,usage){
 if(!usage)return;
 ledger.record({workspaceId,sessionId,requestId:randomUUID(),providerId:provider,modelId:model,inputTokens:usage.inputTokens,outputTokens:usage.outputTokens,costMicros:rates?calculateCostMicros(usage.inputTokens,usage.outputTokens,rates):null,createdAt:Date.now()});
 },summary:()=>ledger.summary(workspaceId,sessionId),close:()=>ledger.close()};
}
