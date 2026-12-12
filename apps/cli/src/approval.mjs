export async function confirmAction(rl,question,{signal}={}){
 signal?.throwIfAborted();
 const answer=await rl.question(question+' [y/N] ',{signal});
 signal?.throwIfAborted();
 return typeof answer==='string'&&answer.trim().toLowerCase()==='y';
}
