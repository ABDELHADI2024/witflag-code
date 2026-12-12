import {decideRecovery} from "../../recovery/src/index.ts";
type Observation={startedAt:number;lastProgressAt:number;now:number;attempts:number;failureCodes:readonly string[];effects:"clear"|"uncertain";activity:"healthy"|"idle";budgetAvailable:boolean;fallbackAuthorized:boolean;quotaExhausted:boolean};
type Policy={stallMs:number;deadlineMs:number;maxAttempts:number};
export function superviseAgent(input:Observation,policy:Policy){
 const o=structuredClone(input),p=structuredClone(policy);
 if(![o.startedAt,o.lastProgressAt,o.now,o.attempts,p.stallMs,p.deadlineMs,p.maxAttempts].every(n=>Number.isSafeInteger(n)&&n>=0)||o.startedAt>o.lastProgressAt||o.lastProgressAt>o.now||p.stallMs<1||p.deadlineMs<p.stallMs||p.maxAttempts<1||p.maxAttempts>10||o.failureCodes.length>32||o.failureCodes.some(x=>typeof x!=="string"||!/^[A-Za-z0-9_.-]{1,128}$/.test(x))||!["clear","uncertain"].includes(o.effects)||!["healthy","idle"].includes(o.activity)||![o.budgetAvailable,o.fallbackAuthorized,o.quotaExhausted].every(x=>typeof x==="boolean"))throw Error("Invalid supervision input");
 if(o.effects==="uncertain")return {decision:"escalate",reason:"uncertain_effects"} as const;
 if(!o.budgetAvailable)return {decision:"escalate",reason:"budget"} as const;
 if(o.now-o.startedAt>=p.deadlineMs)return {decision:"escalate",reason:"deadline"} as const;
 if(o.quotaExhausted)return {decision:o.fallbackAuthorized&&o.attempts<p.maxAttempts?"fallback":"escalate",reason:"quota"} as const;
 const n=o.failureCodes.length,repeated=n>=2&&o.failureCodes[n-1]===o.failureCodes[n-2];
 const decision=decideRecovery({attempts:o.attempts,maxAttempts:p.maxAttempts,elapsedWithoutProgressMs:o.now-o.lastProgressAt,stallMs:p.stallMs,healthyActivity:o.activity==="healthy",repeatedFailure:repeated,fallbackAuthorized:o.fallbackAuthorized,budgetAvailable:o.budgetAvailable});
 return {decision,reason:repeated?"repeated_failure":decision==="continue"?"healthy_or_recent":"stall"} as const;
}
