export type FailureKind="rate_limited"|"quota_exhausted"|"authentication"|"permission"|"unavailable"|"unknown";
export class ProviderFailure extends Error{
 readonly kind:FailureKind; readonly retryAt:number|undefined; readonly status:number|undefined;
 constructor(kind:FailureKind,retryAt?:number,status?:number){super("Provider failure: "+kind);this.name="ProviderFailure";this.kind=kind;this.retryAt=retryAt;this.status=status;}
}
export function retryAfter(value:string|null,now:number):number|undefined{
 if(!Number.isSafeInteger(now)||now<0)throw Error("Invalid clock");
 if(!value||value.length>128)return undefined;
 const v=value.trim();
 if(/^\d+$/.test(v)){const at=now+Number(v)*1000;return Number.isSafeInteger(at)?at:undefined;}
 if(!/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(v))return undefined;
 const at=Date.parse(v);return Number.isSafeInteger(at)?Math.max(now,at):undefined;
}
export function classifyHttp(status:number,header:string|null,now:number,body?:string):ProviderFailure{
 let code="";
 if(typeof body==="string"&&body.length<=8192){try{const value=JSON.parse(body);const e=value?.error??value;code=[e?.code,e?.type,e?.status,e?.message].filter(x=>typeof x==="string").join(" ").toLowerCase();}catch{}}
 const quota=status===402||/insufficient[_ -]quota|quota[_ -]exhausted|billing[_ -]hard[_ -]limit|resource[_ -]exhausted|usage[_ -]limit/.test(code);
 const kind:FailureKind=quota?"quota_exhausted":status===429?"rate_limited":status===401?"authentication":status===403?"permission":status>=500&&status<=599?"unavailable":"unknown";
 return new ProviderFailure(kind,kind==="rate_limited"||kind==="unavailable"?retryAfter(header,now):undefined,status);
}
export async function classifyResponse(response:Pick<Response,"status"|"headers"|"body">,now=Date.now()):Promise<ProviderFailure>{
 let body="";
 if(response.body){const reader=response.body.getReader(),decoder=new TextDecoder();let size=0;try{while(size<=8192){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>8192)break;body+=decoder.decode(part.value,{stream:true});}body+=decoder.decode();}catch{}finally{try{await reader.cancel();}catch{}reader.releaseLock();}}
 return classifyHttp(response.status,response.headers.get("Retry-After"),now,body.slice(0,8192));
}
export function availabilityDecision(failure:ProviderFailure,options:{budgetAvailable:boolean;attempts:number;maxAttempts:number;now:number;uncertain:boolean}){
 if(!Number.isSafeInteger(options.attempts)||options.attempts<0||!Number.isSafeInteger(options.maxAttempts)||options.maxAttempts<1||options.maxAttempts>10||!Number.isSafeInteger(options.now)||options.now<0)throw Error("Invalid recovery limits");
 if(options.uncertain||!options.budgetAvailable)return {action:"review" as const};
 if(failure.kind==="authentication"||failure.kind==="permission"||failure.kind==="unknown")return {action:"review" as const};
 if(failure.kind==="quota_exhausted"||options.attempts>=options.maxAttempts)return {action:"offer_switch" as const};
 const delay=Math.min(60000,1000*2**Math.min(options.attempts,6));
 const retryAt=Math.max(options.now+delay,failure.retryAt??0);
 if(!Number.isSafeInteger(retryAt)||retryAt-options.now>300000)return {action:"offer_switch" as const};
 return {action:"wait" as const,retryAt};
}
