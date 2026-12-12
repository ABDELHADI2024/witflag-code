const kinds=["result","assistance","incident","context"] as const;
type Kind=typeof kinds[number];
type Draft={id:string;to:string;taskId:string;kind:Kind;body:string};
type Envelope=Draft&{missionId:string;from:string;sequence:number;trust:"untrusted"};
type Link={from:string;to:string};
const valid=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_.-]{1,128}$/.test(s);
export class AgentMailbox{
 private readonly missionId:string;
 private readonly members:Set<string>;
 private readonly links:Link[];
 private readonly messages:Envelope[]=[];
 private readonly limit:number;
 constructor(missionId:string,members:readonly string[],links:readonly Link[],limit=256){
  if(!valid(missionId)||members.length<1||members.length>128||members.some(x=>!valid(x))||new Set(members).size!==members.length||links.length>16384||!Number.isSafeInteger(limit)||limit<1||limit>1024)throw Error("Invalid mailbox configuration");
  this.missionId=missionId;this.members=new Set(members);this.links=structuredClone([...links]);this.limit=limit;
  if(this.links.some(l=>!this.members.has(l.from)||!this.members.has(l.to)||l.from===l.to))throw Error("Invalid communication link");
 }
 send(actor:string,input:Draft):Envelope{
  const d=structuredClone(input);
  if(!this.members.has(actor)||!this.links.some(l=>l.from===actor&&l.to===d.to))throw Error("Communication denied");
  if(!valid(d.id)||!valid(d.taskId)||!kinds.includes(d.kind)||typeof d.body!=="string"||!d.body.trim()||Buffer.byteLength(d.body,"utf8")>8192)throw Error("Invalid message");
  if(this.messages.length>=this.limit||this.messages.some(m=>m.id===d.id))throw Error("Mailbox capacity or duplicate");
  const m:Envelope={id:d.id,to:d.to,taskId:d.taskId,kind:d.kind,body:d.body,missionId:this.missionId,from:actor,sequence:this.messages.length+1,trust:"untrusted"};
  this.messages.push(m);return structuredClone(m);
 }
 inbox(actor:string,after=0):Envelope[]{
  if(!this.members.has(actor)||!Number.isSafeInteger(after)||after<0)throw Error("Invalid inbox request");
  return structuredClone(this.messages.filter(m=>m.to===actor&&m.sequence>after));
 }
}
