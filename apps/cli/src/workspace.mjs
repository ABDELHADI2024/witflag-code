import { realpath } from 'node:fs/promises';
import { Gateway } from '../../../packages/gateway/src/index.ts';
import { ToolRegistry } from '../../../packages/extensions/src/index.ts';
import { registerReadTools } from '../../../packages/native-tools/src/index.ts';
import { registerExplorer } from '../../../packages/native-tools/src/explorer.ts';
import { searchWorkspace } from '../../../packages/native-tools/src/search.ts';
import { prepareEdit } from '../../../packages/native-tools/src/edit.ts';
export async function workspaceTools(workspace, {audit=async()=>{}}={}) {
 const root=await realpath(workspace), registry=new ToolRegistry();
 const gateway=new Gateway({policy:{workspaceRoot:root,capabilities:['workspace.read']},budgetMicros:0,approve:async()=>true,audit});
 await registerReadTools(registry,gateway,root,'cli');
 await registerExplorer(registry,gateway,root,'cli');
 const authorize=async tool=>tool.permission==='workspace.read';
 return {
  read:(name,signal)=>registry.call('native.read',{name},authorize,signal),
  list:signal=>registry.call('native.list',{},authorize,signal),
  search:(query,signal)=>searchWorkspace(registry,query,authorize,signal),
  propose:(name,expected,replacement,signal)=>prepareEdit(registry,name,expected,replacement,authorize,signal)
 };
}
