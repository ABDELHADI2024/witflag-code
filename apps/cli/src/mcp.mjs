import {isAbsolute} from 'node:path';
import {ToolRegistry} from '../../../packages/extensions/src/index.ts';
export async function mcpCommand({executable,args=[],tool,input={},signal,connect}){
 if(!isAbsolute(executable)||/\.(cmd|bat|ps1)$/i.test(executable)||args.length>32||args.some(a=>typeof a!=='string'||a.includes('\0')||a.length>2048))throw Error('Invalid executable profile');
 signal.throwIfAborted();
 const {registerServer,connectTransport}=await import('../../../packages/mcp/src/index.ts');
 const open=connect??(async()=>{
  const {StdioClientTransport}=await import('../../../packages/mcp/src/stdio.ts');
  return connectTransport(new StdioClientTransport({command:executable,args,env:{},stderr:'ignore'}));
 });
 const port=await open();
 try{
  signal.throwIfAborted();
  if(!tool){const tools=await port.listTools();if(tools.length>100)throw Error('Tool limit');return tools.map(t=>({name:t.name,description:String(t.description??'').slice(0,1000)}));}
  const registry=new ToolRegistry();
  await registerServer(registry,'cli',port,new Set([tool]));
  const result=await registry.call('mcp.cli.'+tool,input,async t=>t.permission==='mcp.call'&&t.id==='mcp.cli.'+tool,signal);
  if(Buffer.byteLength(JSON.stringify(result))>65536)throw Error('Result too large');
  return result;
 }finally{await port.close();}
}
