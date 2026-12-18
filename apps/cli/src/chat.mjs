import { createInterface } from 'node:readline/promises';
import {prepareContext,budgetLine} from './context-budget.mjs';
import { ask } from './ask.mjs';
import {createTerminalStream} from './tui-stream.mjs';
import {listModels} from './models.mjs';
import {providerCatalog} from './provider-catalog.mjs';
import {renderStatus,terminalText} from './tui-status.mjs';
export const clean = text => text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
export async function chat({provider, model, input=process.stdin, output=process.stdout, request=ask, session, tui=false, discover=listModels}) {
 if (!Object.hasOwn(providerCatalog,provider) || !/^[A-Za-z0-9._:/-]{1,256}$/.test(model ?? '')) throw Error('Valid --provider and --model required');
 let manual=false;
 let history=session?session.load():[];
 manual=Boolean(session?.meta?.compact?.manual);
 const commands=[];
 const aliases=new Map([['/h','/help'],['/q','/exit'],['/s','/status']]);
 const rl=createInterface({input,output,terminal:Boolean(input.isTTY && output.isTTY),historySize:100,removeHistoryDuplicates:true});
 let active, interrupted=false;
 const write=t=>output.write(t);
 const interactive=tui&&input.isTTY&&output.isTTY;
 const prompt=()=>{if(interactive)write('\nwitflag ['+terminalText(provider)+'/'+terminalText(model)+'] > ');};
 const cancel=()=>{if(active) active.abort();else {interrupted=true;rl.close();}};
 rl.on('SIGINT',cancel);
 process.on('SIGINT',cancel);
 try {
  write('WITFLAG CHAT — /help for commands\n');
  if(tui)write(renderStatus({provider,model,turns:history.length/2})+'\n');
  if(tui)write('Commands: /help /compact /clear /status /providers /models /exit\n');
  prompt();
  for await (const raw of rl) {
   try {
   if(interrupted) break;
   const line=aliases.get(raw.trim())??raw.trim(); if(!line) continue;
   if(line==='/history'){write(commands.map((c,i)=>`${i+1}. ${terminalText(c)}`).join('\n')+'\n');continue;}
   if(line==='/history-clear'){commands.length=0;if(Array.isArray(rl.history))rl.history.length=0;write('Command history cleared\n');continue;}
   if(/^\/(help|status|providers|models|clear|exit)$/.test(line)){commands.push(line);if(commands.length>100)commands.shift();}
   if(line==='/exit') break;
   if(line==='/status'){write((tui?renderStatus({provider,model,session:session?'persistent':'temporary',turns:history.length/2}):JSON.stringify({provider,model,messages:history.length,persistent:Boolean(session)}))+'\n');continue;}
   if(line==='/help'){write('/help /clear /status /providers /models /model ID /provider NAME ID /history /history-clear /exit (aliases: /h /s /q)\n');continue;}
   if(line==='/providers'){write(Object.keys(providerCatalog).join('\n')+'\n');continue;}
   if(line==='/models'){
    active=new AbortController();
    try{const result=await discover(provider,{signal:active.signal});write(result.models.slice(0,100).map(terminalText).join('\n')+'\n');if(result.partial||result.models.length>100)write('Partial display; use witflag models list for more\n');}catch{write('Model discovery failed or cancelled\n');}finally{active=undefined;}continue;
   }
   if(line==='/compact'){
    try{
     const fitted=prepareContext({provider,model,history,force:true});
     if(fitted.summary){
      if(session)session.save(history,{...session.meta,compact:{...fitted.summary,manual:true}});
      manual=true;
     }
     write(budgetLine(fitted)+'\n');
    }catch{write('Compaction failed. Original history retained.\n');}
    continue;
   }
   if(line==='/clear'){if(session)session.save([]);history=[];manual=false;write('History cleared\n');continue;}
   if(session && (line.startsWith('/model ')||line.startsWith('/provider '))){write('Persistent session uses a fixed provider and model\n');continue;}
   if(line.startsWith('/model ')){const id=line.slice(7).trim();if(!/^[A-Za-z0-9._:/-]{1,256}$/.test(id)){write('Invalid model\n');continue;}model=id;write('Model: '+model+'\n');continue;}
   if(line.startsWith('/provider ')){const parts=line.split(/\s+/);const [,p,m]=parts;if(parts.length!==3||!Object.hasOwn(providerCatalog,p)||!/^[A-Za-z0-9._:/-]{1,256}$/.test(m??'')){write('Invalid provider or model\n');continue;}provider=p;model=m;history=[];manual=false;write('Provider changed; history cleared\n');continue;}
   if(line.startsWith('/')){write('Unknown command\n');continue;}
   active=new AbortController();let answer='';
   const renderer=tui?createTerminalStream(write,{color:Boolean(output.isTTY&&!process.env.NO_COLOR)}):null;
   try {
    const fitted=prepareContext({provider,model,prompt:line,history,force:manual,signal:active.signal});
    if(fitted.summary)write(budgetLine(fitted)+'\n');
    const usage=await request({provider,model,prompt:line,history:fitted.history,signal:AbortSignal.any([active.signal,AbortSignal.timeout(120000)]),onText:t=>{answer+=t;if(renderer)renderer.push(t);else write(clean(t));}});
    renderer?.flush();
    const next=[...history,{role:'user',content:line},{role:'assistant',content:answer}].slice(-126);
    while(next.length>2&&Buffer.byteLength(JSON.stringify(next))>2097152)next.splice(0,2);if(session)session.save(next,{...session.meta,compact:fitted.summary?{...fitted.summary,manual}:null});history=next;
    write('\n'+(usage?'Tokens: '+usage.inputTokens+' in / '+usage.outputTokens+' out\n':''));
   }catch{renderer?.flush();write('\nRequest failed or cancelled; history unchanged\n');}finally{active=undefined;}
   }finally{if(!interrupted&&raw.trim()!=='/exit')prompt();}
  }
 }finally{process.removeListener('SIGINT',cancel);rl.close();}
}
