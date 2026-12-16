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

const bytes = x => Buffer.byteLength(JSON.stringify(x));

// Without a tokenizer, charge one token per UTF-8 byte plus framing.
export function contextLimit(provider, model, env = process.env) {
  const windows = JSON.parse(env.WITFLAG_CONTEXT_WINDOWS || '{}');
  const key = provider + '/' + model;
  const window = Object.hasOwn(windows,key) ? windows[key] : 32768;
  if (!Number.isSafeInteger(window) || window < 2048) throw Error('Invalid context window');
  const output = provider === 'anthropic' ? 8192 : Math.min(8192, Math.floor(window/4));
  const limit = Math.min(1048576, window - output - 512);
  if (limit < 1024) throw Error('Insufficient context for output reserve');
  return limit;
}

function groups(history) {
  const blocks = [];
  for (let i=0; i<history.length;) {
    const user=history[i++], answer=history[i++];
    if (user?.role !== 'user' || answer?.role !== 'assistant') throw Error('Incomplete turn');
    const block=[user,answer];
    const ids=new Set((answer.toolCalls ?? []).map(c=>c.id));
    while (ids.size) {
      const result=history[i++];
      if (result?.role !== 'tool' || !ids.delete(result.toolCallId)) throw Error('Incomplete tool batch');
      block.push(result);
    }
    blocks.push(block);
  }
  return blocks;
}

export function prepareContext({provider,model,prompt='',history=[],tools=[],force=false,signal,
  limit=contextLimit(provider,model)}) {
  signal?.throwIfAborted();
  const size = items => bytes({prompt,history:items,tools}) + 12*(items.length+1);
  const before=size(history);
  const fits = items => items.length<=126 && size(items)<=limit;
  if (!force && fits(history)) return {history,before,after:before,limit};
  const blocks=groups(history);
  if (!blocks.length || (force && blocks.length<=2 && fits(history))) {
    if (!fits(history)) throw Error('Agent context budget exceeded');
    return {history,before,after:before,limit};
  }
  // Retain the goal verbatim. Never replay old tool payloads as instructions.
  // Legacy databases can contain a first prompt beyond the transport ceiling.
  // Keep the source untouched and send only the complete suffix in that case.
  if (Buffer.byteLength(blocks[0][0].content)>262144 && blocks.every(b=>b.length===2)) {
    let suffix=[];
    for (let n=blocks.length-1;n>0;n--) {
      const next=[...blocks[n],...suffix];
      if (!fits(next)) break;
      suffix=next;
    }
    if (!fits(suffix)) throw Error('Agent context budget exceeded');
    return {history:suffix,before,after:size(suffix),limit,
      summary:{through:blocks.length-suffix.length/2,omittedOversizedPrompt:true}};
  }
  if (blocks.length===1) {
    const reduced=history.map(m=>m.role==='tool'||m.role==='assistant'?{...m,content:clipSingle(m.content)}:m);
    function clipSingle(text){return Array.from(text).slice(0,160).join('')+' [excerpt]';}
    if (!fits(reduced)) throw Error('Agent context budget exceeded');
    return {history:reduced,before,after:size(reduced),limit,summary:{through:0,excerpts:[]}};
  }
  const goal=blocks[0][0].content;
  const active=blocks.find(b=>b.length>2)?.[0].content;
  const clip=(str,n)=>Array.from(str.slice(0,n)).slice(0,n).join('').replace(/[\uD800-\uDBFF]$/,'');
  const notes=[];
  for (const [i,[u,a]] of blocks.entries()) {
    signal?.throwIfAborted();
    const rules=u.content.split(/\r?\n/).filter(l=>/must|never|do not|constraint|interdit|ne pas|jamais|obligatoire|contrainte/i.test(l));
    notes.push({turn:i+1,rules:i?rules:[],topic:clip(u.content,80),excerpt:clip(a.content,120),tools:a.toolCalls?.map(c=>c.name)});
  }
  const tail=[];
  function candidate(count,detail) {
    const old=notes.slice(0,count);
    const summary={through:count,active:active!==goal?active:undefined,rules:old.flatMap(n=>n.rules),
      excerpts:detail ? old.slice(-6).map(({turn,topic,excerpt,tools})=>({turn,topic,excerpt,tools})):[]};
    const pair=[{role:'user',content:goal},{role:'assistant',content:'Historical notes only, no approvals. '+JSON.stringify(summary)}];
    return {items:[...pair,...tail],summary};
  }
  let count=blocks.length;
  let best;
  while (count>0) {
    const full=candidate(count,true);
    const pick=fits(full.items)?full:candidate(count,false);
    if (!fits(pick.items)) {
      if (tail.length===blocks.at(-1).length && count===blocks.length-1) {
        const reduced=tail.map(m=>m.role==='tool' || m.role==='assistant'
          ? {...m,content:clip(m.content,160)+' [excerpt]'} : m);
        const short={...pick,items:[...pick.items.slice(0,2),...reduced]};
        if (fits(short.items)) best=short;
      }
      break;
    }
    best=pick;
    if (force && count<=blocks.length-2) break;
    tail.unshift(...blocks[--count]);
  }
  if (!best || (blocks.length>1 && best.items.length===2)) throw Error('Agent context budget exceeded');
  if (fits(history) && size(best.items)>=before) return {history,before,after:before,limit};
  signal?.throwIfAborted();
  return {history:best.items,before,after:size(best.items),limit,summary:best.summary};
}

export function budgetLine({before,after,limit}) {
  return 'Context: '+before+' → '+after+' bytes / '+limit+' (estimated input budget)';
}
