export function fitContext({prompt,history=[],references=[],maxBytes=65536}){
 if(typeof prompt!=='string'||!Array.isArray(history)||!Array.isArray(references)||!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>1048576)throw Error('Invalid context budget');
 if(history.length%2||history.some((m,i)=>!m||m.role!==(i%2?'assistant':'user')||typeof m.content!=='string'))throw Error('Invalid conversation pairs');
 const result={prompt,history:[],references:[]};
 const size=()=>Buffer.byteLength(JSON.stringify(result));
 if(size()>maxBytes)throw Error('Prompt exceeds context budget');
 for(let i=history.length-2;i>=0;i-=2){
  result.history.unshift(...history.slice(i,i+2).map(({role,content})=>({role,content})));
  if(size()>maxBytes){result.history.splice(0,2);break;}
 }
 for(const ref of references.slice(0,32)){
  if(!ref||typeof ref.path!=='string'||ref.path.length>4096||!Array.isArray(ref.lines)||ref.lines.some(n=>!Number.isSafeInteger(n)||n<1))throw Error('Invalid context reference');
  result.references.push({path:ref.path,lines:ref.lines.slice(0,5)});
  if(size()>maxBytes){result.references.pop();break;}
 }
 return {...result,bytes:size(),droppedMessages:history.length-result.history.length,droppedReferences:references.length-result.references.length};
}
