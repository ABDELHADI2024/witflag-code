import {evaluatePolicy} from "../../policy/src/index.ts";
import type {Policy} from "../../policy/src/index.ts";
export function browserRequestAllowed(url:string,method:string,policy:Policy,redirected:boolean):boolean{
 if(redirected!==false||!["GET","HEAD"].includes(method)||typeof url!=="string"||url.length>8192)return false;
 try{
  const u=new URL(url);
  if(u.username||u.password||!["http:","https:"].includes(u.protocol))return false;
  return evaluatePolicy({capability:"browser.navigate",target:u.href},policy).allowed&&evaluatePolicy({capability:"network.request",target:u.href},policy).allowed;
 }catch{return false;}
}
