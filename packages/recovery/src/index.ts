export interface RecoveryInput { attempts:number; maxAttempts:number; elapsedWithoutProgressMs:number; stallMs:number; healthyActivity:boolean; repeatedFailure:boolean; fallbackAuthorized:boolean; budgetAvailable:boolean }
export type RecoveryDecision = "continue" | "retry_distinct" | "fallback" | "escalate";
export function decideRecovery(i:RecoveryInput):RecoveryDecision {
 if (![i.attempts,i.maxAttempts,i.elapsedWithoutProgressMs,i.stallMs].every(Number.isFinite) || !Number.isInteger(i.attempts)||!Number.isInteger(i.maxAttempts)||i.attempts<0||i.maxAttempts<1||i.stallMs<=0||i.elapsedWithoutProgressMs<0) throw new Error("Invalid recovery limits");
 if(!i.budgetAvailable)return "escalate";
 if(!i.repeatedFailure&&(i.healthyActivity||i.elapsedWithoutProgressMs<i.stallMs))return "continue";
 if(i.attempts>=i.maxAttempts)return "escalate";
 return i.repeatedFailure&&i.fallbackAuthorized?"fallback":"retry_distinct";
}
