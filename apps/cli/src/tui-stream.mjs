export function createTerminalStream(write,{color=false}={}){
 let pending='',fenced=false;
 const safe=s=>s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'');
 const paint=(s,code)=>color?'\x1b['+code+'m'+s+'\x1b[0m':s;
 function line(s){
  if(/^\s*```/.test(s)){fenced=!fenced;return paint(s,'2');}
  if(fenced)return paint(s,'36');
  if(/^#{1,6} /.test(s))return paint(s,'1');
  return s;
 }
 return {push(chunk){
  pending+=safe(chunk);
  let i;while((i=pending.indexOf('\n'))>=0){write(line(pending.slice(0,i))+'\n');pending=pending.slice(i+1);}
  if(pending.length>4096){write(pending);pending='';}
 },flush(){if(pending)write(line(pending));pending='';fenced=false;}};
}
