import {createInterface} from 'node:readline/promises';
import {listModels} from './models.mjs';
export function selectModel(models,answer){
 if(!Array.isArray(models)||typeof answer!=='string'||!/^\d{1,5}$/.test(answer.trim()))throw Error('Invalid model selection');
 const index=Number(answer.trim())-1;
 if(index<0||index>=models.length)throw Error('Invalid model selection');
 return models[index];
}
export async function chooseModel(provider,{input=process.stdin,output=process.stderr,discover=listModels}={}){
 if(!input.isTTY||!output.isTTY)throw Error('Interactive terminal required');
 const {models,partial}=await discover(provider);
 if(!models.length)throw Error('No models available');
 const rl=createInterface({input,output});
 const controller=new AbortController();
 const cancel=()=>controller.abort();
 rl.on('SIGINT',cancel);rl.once('close',cancel);
 try{
 if(partial)output.write('Warning: incomplete model catalog\n');
 const query=(await rl.question('Filter models (empty for all): ',{signal:controller.signal})).trim().toLowerCase();
 const filtered=models.filter(m=>m.toLowerCase().includes(query)).slice(0,100);
 if(!filtered.length)throw Error('No matching models');
 filtered.forEach((m,i)=>output.write((i+1)+'. '+m+'\n'));
 return selectModel(filtered,await rl.question('Select model number: ',{signal:controller.signal}));
 }finally{rl.close();}
}
