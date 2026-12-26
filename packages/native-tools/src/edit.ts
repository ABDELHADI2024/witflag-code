import {createHash} from "node:crypto";
import type {ToolRegistry,Tool} from "../../extensions/src/index.ts";
const hash=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
export interface EditProposal {path:string;beforeHash:string;afterHash:string;before:string;after:string}
export async function prepareEdit(registry:ToolRegistry,path:string,expected:string,replacement:string,authorize:(tool:Tool,input:unknown)=>Promise<boolean>,signal:AbortSignal):Promise<EditProposal>{
 if(typeof expected!=="string"||typeof replacement!=="string"||Buffer.byteLength(expected)>1048576||Buffer.byteLength(replacement)>1048576)throw Error("Invalid edit");
 const before=await registry.call("native.read",{name:path},authorize,signal);
 if(typeof before!=="string")throw Error("Invalid source");
 const at=before.indexOf(expected);
 const ambiguous=expected.length===0 ? before.length!==0 : before.indexOf(expected,at+1)>=0;
 if(at<0||ambiguous)throw Error("Expected exactly one match");
 const after=before.slice(0,at)+replacement+before.slice(at+expected.length);
 if(Buffer.byteLength(after)>1048576||after.includes("\0")||after===before)throw Error("Invalid result");
 signal.throwIfAborted();
 return {path,beforeHash:hash(before),afterHash:hash(after),before,after};
}
export function verifyProposal(p:EditProposal,current:string){
 return p.before===current&&hash(current)===p.beforeHash&&hash(p.after)===p.afterHash&&Buffer.byteLength(p.after)<=1048576&&!p.after.includes("\0")&&p.after!==current;
}
