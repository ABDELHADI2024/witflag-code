import {createHash} from "node:crypto";
import {browserScope} from "./session-contract.ts";
import type {BrowserScope} from "./session-contract.ts";
type CaptureScope={scope:BrowserScope;tabId:string;revision:string;generation:number;width:number;height:number};
export function visualEvidence(input:CaptureScope,png:Uint8Array){
 const scope=browserScope(input.scope);
 const {tabId,revision,generation,width,height}=input;
 if(typeof tabId!=="string"||!/^[A-Za-z0-9_.-]{1,128}$/.test(tabId)||typeof revision!=="string"||!revision.trim()||Buffer.byteLength(revision)>512||!Number.isSafeInteger(generation)||generation<1||![width,height].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=4096)||width*height>8388608)throw Error("Invalid capture scope");
 if(!(png instanceof Uint8Array)||png.byteLength<33||png.byteLength>8388608)throw Error("Invalid capture size");
 const b=Buffer.from(png);
 if(!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.readUInt32BE(8)!==13||b.toString("ascii",12,16)!=="IHDR"||b.readUInt32BE(16)!==width||b.readUInt32BE(20)!==height)throw Error("Invalid PNG header");
 return {scope,tabId,revision,generation,width,height,bytes:b.length,sha256:createHash("sha256").update(b).digest("hex"),trust:"untrusted" as const,transmitted:false as const};
}
export function compareVisualBytes(before:ReturnType<typeof visualEvidence>,after:ReturnType<typeof visualEvidence>){
 if(JSON.stringify(browserScope(before.scope))!==JSON.stringify(browserScope(after.scope))||before.tabId!==after.tabId||before.width!==after.width||before.height!==after.height)throw Error("Incomparable captures");
 return {identicalBytes:before.sha256===after.sha256,visualVerdict:"NOT_RUN" as const};
}
