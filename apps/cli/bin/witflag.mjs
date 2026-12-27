#!/usr/bin/env node
import {confirmAction} from '../src/approval.mjs';
import { isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { ask } from '../src/ask.mjs';
import { chat } from '../src/chat.mjs';
import { workspaceTools } from '../src/workspace.mjs';
import { terminalDiagnostic } from '../src/terminal.mjs';
import { inspectAgent } from '../src/agent.mjs';
import { ProviderFailure } from '../../../packages/providers/src/availability.ts';
function buildTools(values) {
  const options = {
    allowTerminal: values['allow-terminal'] === true,
    allowBrowser: values['allow-browser'] === true,
  };
  if (values['allow-mcp']) {
    const executable = values['mcp-executable'];
    const args = JSON.parse(values['mcp-args'] ?? '[]');
    if (!executable || !isAbsolute(executable) || !Array.isArray(args) ||
        args.some(arg => typeof arg !== 'string')) {
      throw Error('Explicit absolute MCP executable and JSON argument array required');
    }
    options.mcpProfile = { executable, args };
  }
  return options;
}

const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
try {
  const { values, positionals } = parseArgs({ options: { help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' }, provider: { type: 'string' }, model: { type: 'string' }, workspace: { type: 'string' }, 'git-executable': {type:'string'}, 'checkpoint-db': {type:'string'}, checkpoint: {type:'string'}, 'expected-hash': {type:'string'}, 'allow-terminal': {type:'boolean'}, 'allow-write': {type:'boolean'}, 'allow-read': { type: 'boolean' }, 'allow-browser': {type:'boolean'}, 'allow-mcp': {type:'boolean'}, 'mcp-executable': {type:'string'}, 'mcp-args': {type:'string'}, image: {type:'string'}, 'allow-image': {type:'boolean'}, 'rates-file': {type:'string'}, 'quota-db': {type:'string'}, 'quota-id': {type:'string'}, 'reserve-tokens': {type:'string'}, 'audit-db': {type:'string'}, 'usage-db': {type:'string'}, 'usage-scope': {type:'string'}, session: {type:'string'}, 'session-db': {type:'string'}, 'memory-db': {type:'string'}, 'allow-memory': {type:'boolean'}, 'initial-context': {type:'boolean'}, 'mission-db': {type:'string'}, repo: {type:'string'}, json: {type:'boolean'}, headless: {type:'boolean'} }, allowPositionals: true });
const output = (v) => values.json ? console.log(JSON.stringify(v)) : console.log(String(v));
const outputRaw = (v) => values.json ? process.stdout.write(JSON.stringify(v)) : process.stdout.write(String(v));
  const wantsInterface=!values.help&&!values.version&&!values.headless&&(positionals[0]==='tui'||(!positionals.length&&process.stdin.isTTY&&process.stdout.isTTY));
  if(wantsInterface||(!values.help&&!values.version&&['ask','chat','code','inspect','team','config'].includes(positionals[0]))){
    const {loadConfig}=await import('../src/config.mjs');
    const overrides=Object.fromEntries(['provider','model'].filter(k=>values[k]!==undefined).map(k=>[k,values[k]]));
    const interactiveWorkspace = wantsInterface && process.stdin.isTTY && process.stdout.isTTY
      ? process.cwd()
      : undefined;
    const config=await loadConfig({workspace:values.workspace ?? interactiveWorkspace,overrides});
    Object.assign(values,config);
    if (wantsInterface) {
      // No provider/model is ever assumed: a bare interactive launch with
      // no saved provider opens the provider picker in the interface, like
      // other coding agents: choose provider, enter only the API key,
      // models are then discovered automatically.
    }
    if(positionals[0]==='config'){
      if(positionals.length!==2||positionals[1]!=='show')throw Error('Usage: witflag config show');
      console.log(JSON.stringify(config,null,2));
      process.exit(0);
    }
  }
  if(positionals[0]==='models'&&!values.help&&!values.version){
    if(positionals.length===3&&positionals[1]==='set'&&values.provider){
      const {saveModel}=await import('../src/config.mjs');
      console.log(JSON.stringify(await saveModel(values.provider,positionals[2])));
      process.exit(0);
    }
    if(positionals.length===2&&positionals[1]==='select'&&values.provider){
      const {chooseModel}=await import('../src/model-select.mjs');
      console.log(JSON.stringify({provider:values.provider,model:await chooseModel(values.provider)}));
      process.exit(0);
    }
    if(positionals.length!==2||positionals[1]!=='list'||!values.provider)throw Error('Usage: witflag models list|select --provider NAME');
    const {listModels}=await import('../src/models.mjs');
    console.log(JSON.stringify(await listModels(values.provider),null,2));
    process.exit(0);
  }
  if(positionals[0]==='providers'&&!values.help&&!values.version){
    if(positionals.length!==2||positionals[1]!=='list')throw Error('Usage: witflag providers list');
    const {providerCatalog}=await import('../src/provider-catalog.mjs');
    console.log(JSON.stringify(Object.entries(providerCatalog).map(([id,p])=>({id,adapter:p.adapter,credential:p.credential})),null,2));
    process.exit(0);
  }
  if(positionals[0]==='auth'&&!values.help&&!values.version){
    const {credentialStatus,credentialName}=await import('../src/credentials.mjs');
    const {lazyVault}=await import('../src/vault.mjs');
    if(positionals.length===2&&positionals[1]==='status'){
      console.log(JSON.stringify(await credentialStatus({vault:lazyVault}),null,2));
    }else if(positionals.length===3&&positionals[1]==='logout'){
      credentialName(positionals[2]);await lazyVault.delete(positionals[2]);console.log('Stored credential removed; environment variables are unchanged');
    }else if(positionals.length===3&&positionals[1]==='login'){
      credentialName(positionals[2]);
      const {readSecret}=await import('../src/secret-input.mjs');
      const secret=await readSecret();
      await lazyVault.set(positionals[2],secret);
      console.log('Credential stored in native vault');
    }else throw Error('Usage: witflag auth status | auth login PROVIDER | auth logout PROVIDER');
    process.exit(0);
  }
  if(values['initial-context']&&(!values.workspace||!values['allow-read']||!['code','inspect'].includes(positionals[0])))throw Error('Initial context requires code or inspect, workspace and read consent');
  if(values['memory-db']&&(!values.workspace||!['memory','code','inspect'].includes(positionals[0])))throw Error('Memory requires explicit workspace and supported command');
  if(values['allow-memory']&&(!values['memory-db']||!['code','inspect'].includes(positionals[0])))throw Error('Memory sharing requires database and agent command');
  if(values['memory-db']&&positionals[0]!=='memory'&&!values['allow-memory'])throw Error('Explicit --allow-memory required; notes may be sent to provider');
  if(positionals[0]==='memory'&&!values.help&&!values.version){
    if(!values['memory-db']||!values.workspace)throw Error('Memory database and workspace required');
    const [,action,key,value]=positionals;
    if(!(action==='list'&&positionals.length===2||action==='remember'&&positionals.length===4||action==='forget'&&positionals.length===3))throw Error('Invalid memory command');
    const {openProjectMemory}=await import('../src/context-memory.mjs');
    const memory=await openProjectMemory(values['memory-db'],values.workspace);
    try{if(action==='remember'){memory.remember(key,value);console.log('Memory saved');}else if(action==='forget')console.log(JSON.stringify({removed:memory.forget(key)}));else console.log(JSON.stringify(memory.list(),null,2));}finally{memory.close();}
    process.exit(0);
  }
  const auditedOperation=async(tool,run)=>{if(!values['audit-db'])return run();const {openAudit,auditOperation}=await import('../src/audit.mjs');const ledger=openAudit(values['audit-db']);try{return await auditOperation(ledger.record,tool,true,run);}finally{ledger.close();}};
  const auditedInspect=async opts=>{opts={...opts,initialContext:values['initial-context']===true,memoryDatabase:values['allow-memory']?values['memory-db']:undefined};if(!values['audit-db'])return inspectAgent(opts);const {openAudit}=await import('../src/audit.mjs');const ledger=openAudit(values['audit-db']);try{return await inspectAgent({...opts,audit:ledger.record});}finally{ledger.close();}};
  const auditDenied=async tool=>{if(!values['audit-db'])return;const {openAudit}=await import('../src/audit.mjs');const {randomUUID}=await import('node:crypto');const ledger=openAudit(values['audit-db']);try{await ledger.record({id:randomUUID(),actor:'cli',toolId:tool,status:'denied',costMicros:0});}finally{ledger.close();}};
  if(Boolean(values['usage-db'])!==Boolean(values['usage-scope']))throw Error('Provide both usage options');
  const rates=values['rates-file']?JSON.parse(readFileSync(values['rates-file'],'utf8')):null;
  if(rates&&!values['usage-db'])throw Error('Rates require usage database');
  const trackedRequest=async opts=>{
    const rate=rates?.[opts.provider]?.[opts.model];
    if(rate!==undefined&&(!rate||!['inputMicrosPerMillion','outputMicrosPerMillion'].every(k=>Number.isSafeInteger(rate[k])&&rate[k]>=0&&rate[k]<=1000000000000)))throw Error('Invalid model rates');
    return await auditedOperation('provider.request',async()=>{
      let usage;
      if(values['quota-db']){
        const {openQuota,runWithReservation}=await import('../src/quota.mjs');
        const q=openQuota(values['quota-db']);
        try{usage=await runWithReservation(q,values['quota-id'],Number(values['reserve-tokens']),()=>ask(opts));}finally{q.close();}
      }else usage=await ask(opts);
      if(values['usage-db']){const {usageRecorder}=await import('../src/usage.mjs');const recorder=usageRecorder(values['usage-db'],values['usage-scope'],values.session??positionals[0],rate);try{recorder.record(opts.provider,opts.model,usage);}finally{recorder.close();}}
      return usage;
    });
  };
  if(values['quota-db']&&(!values['quota-id']||(positionals.length!==0&&!['quota','ask','chat','tui','inspect','code','team'].includes(positionals[0]))))throw Error('Unsupported quota command or missing quota ID');
  if(!values['quota-db']&&(values['quota-id']||values['reserve-tokens']))throw Error('Quota database required');
  if(values['quota-db']&&positionals[0]!=='quota'&&(!Number.isSafeInteger(Number(values['reserve-tokens']))||Number(values['reserve-tokens'])<=0))throw Error('Positive reservation required');
  if(values.image&&(!values['allow-image']||positionals[0]!=='ask'))throw Error('Image requires ask and explicit --allow-image');
  if (values.version && !positionals.length) console.log(version);
  else if (values.help || (!positionals.length && !wantsInterface) || (positionals.length === 1 && positionals[0] === 'help')) console.log('WITFLAG CLI\nUsage: witflag [--help | --version | doctor]\n  (no command, in a terminal) open the interface directly (saved provider/model from `witflag models set`, otherwise opens the model picker)\n  doctor   Check Node.js runtime\n  memory list|remember KEY VALUE|forget KEY --workspace PATH --memory-db PATH\n  code/inspect: --memory-db PATH --allow-memory (shares notes with provider)\n  providers list\n  models list|select --provider NAME\n  models set ID --provider NAME\n  auth login|logout PROVIDER\n  auth status\n  ask --provider NAME --model ID "prompt"\n  tui --provider NAME --model ID [--workspace PATH --allow-read --allow-write] (full-screen interface: /help, /login PROVIDER masked, /code TASK with in-interface diff approval)\n  chat --provider NAME --model ID [--session ID --session-db PATH]\n  files list|read|search|propose|create|replace|restore [args] --workspace PATH\n  usage summary --usage-db PATH --usage-scope ID\n  quota init START_ISO END_ISO MAX_TOKENS --quota-db PATH --quota-id ID\n  quota status --quota-db PATH --quota-id ID\n  sessions list --session-db PATH\n  audit list --audit-db PATH\n  mission list|latest --workspace PATH --mission-db PATH\n  mission show ID --workspace PATH --mission-db PATH\n  mission cancel ID --workspace PATH --mission-db PATH --allow-write\n  github status --repo OWNER/NAME --allow-read\n  github pr list --repo OWNER/NAME --allow-read\n  github pr view NUMBER --repo OWNER/NAME --allow-read\n  github pr comment NUMBER TEXT --repo OWNER/NAME --allow-write\n  git status|diff|log --workspace PATH --git-executable PATH --allow-read\n  git checkpoint|checkpoints --workspace PATH --git-executable PATH --checkpoint-db PATH --allow-read\n  git commit MESSAGE --workspace PATH --git-executable PATH --allow-read --allow-write\n  git restore FILE --workspace PATH --git-executable PATH --checkpoint-db PATH --checkpoint ID --expected-hash SHA256 --allow-read --allow-write\n  terminal doctor --workspace PATH\n  terminal run EXECUTABLE [args...] --workspace PATH --allow-terminal\n  browser inspect URL --allow-browser\n  team review|plan GOAL --allow-read --workspace PATH --provider NAME --model ID\n  mcp list EXECUTABLE [args...] --allow-mcp\n  mcp call TOOL JSON EXECUTABLE [args...] --allow-mcp\n  Build tools (tui or code): [--allow-terminal] [--allow-browser] [--allow-mcp --mcp-executable PATH --mcp-args JSON]\n  code GOAL --allow-read --allow-write --workspace PATH --provider NAME --model ID\n  inspect --allow-read --workspace PATH --provider NAME --model ID "goal"');
  else if (positionals.length === 1 && positionals[0] === 'doctor') { const [major, minor] = process.versions.node.split('.').map(Number); const ok = major > 22 || (major === 22 && minor >= 18); console.log(`Node.js ${process.versions.node}: ${ok ? 'PASS' : 'FAIL'}`); process.exitCode = ok ? 0 : 1; }
  else if(positionals[0]==='git'&&['checkpoint','checkpoints'].includes(positionals[1])){
    if(positionals.length!==2||!values.workspace||!values['git-executable']||!values['allow-read']||!values['checkpoint-db'])throw Error('Git checkpoint requires workspace, executable, read consent and checkpoint database');
    const {gitCheckpoint}=await import('../src/git.mjs');
    const {openGitCheckpoints}=await import('../src/git-checkpoints.mjs');
    const snapshot=await gitCheckpoint(values.workspace,values['git-executable']);
    const store=openGitCheckpoints(values['checkpoint-db']);
    try{console.log(JSON.stringify(positionals[1]==='checkpoint'?{id:store.save(snapshot),...snapshot}:store.list(snapshot.root),null,2));}finally{store.close();}
  }
  else if(positionals[0]==='git'&&positionals[1]==='commit'){
    if(positionals.length!==3||!values.workspace||!values['git-executable']||!values['allow-write']||!values['allow-read']||!process.stdin.isTTY||!process.stdout.isTTY){await auditDenied('native.git.commit');throw Error('Git commit requires message, workspace, executable, read/write consent and interactive terminal');}
    const {commitGit}=await import('../src/git.mjs');
    const {createInterface}=await import('node:readline/promises');
    const rl=createInterface({input:process.stdin,output:process.stdout});
    const signal=AbortSignal.timeout(120000);
    try{console.log(JSON.stringify(await auditedOperation('native.git.commit',()=>commitGit(values.workspace,values['git-executable'],{message:positionals[2],signal,approve:async p=>{console.log(JSON.stringify(p));return confirmAction(rl,'Commit exactly these staged changes?',{signal});}}))));}finally{rl.close();}
  }
  else if(positionals[0]==='git'&&positionals[1]==='restore'){
    if(positionals.length!==3||!values.workspace||!values['git-executable']||!values['checkpoint-db']||!values.checkpoint||!values['expected-hash']||!values['allow-write']||!values['allow-read']||!process.stdin.isTTY||!process.stdout.isTTY){await auditDenied('native.git.restore');throw Error('Git restore requires file, workspace, executable, checkpoint DB/ID, expected hash, read/write consent and interactive terminal');}
    const {restoreCheckpointFile}=await import('../src/git.mjs');
    const {openGitCheckpoints}=await import('../src/git-checkpoints.mjs');
    const {createInterface}=await import('node:readline/promises');
    const rl=createInterface({input:process.stdin,output:process.stdout});
    const signal=AbortSignal.timeout(120000);
    const store=openGitCheckpoints(values['checkpoint-db']);
    try{
      const checkpoint=store.get(values.checkpoint);
      if(!checkpoint)throw Error('Checkpoint not found');
      console.log(JSON.stringify(await auditedOperation('native.git.restore',()=>restoreCheckpointFile(values.workspace,values['git-executable'],{checkpoint,path:positionals[2],expectedHash:values['expected-hash'],signal,approve:async p=>{console.log(JSON.stringify(p));return confirmAction(rl,'Restore this file from checkpoint?',{signal});}}))));
    }finally{store.close();rl.close();}
  }
  else if(positionals[0]==='git'){
    if(positionals.length!==2||!['status','diff','log'].includes(positionals[1])||!values.workspace||!values['git-executable']||!values['allow-read'])throw Error('Usage: witflag git status|diff|log --workspace PATH --git-executable PATH --allow-read');
    const {inspectGit}=await import('../src/git.mjs');
    console.log(JSON.stringify(await auditedOperation('native.git.'+positionals[1],()=>inspectGit(values.workspace,values['git-executable'],{action:positionals[1]})),null,2));
  }
  else if(positionals[0]==='sessions'&&positionals[1]==='import-legacy'&&positionals.length===3){
    if(!values['session-db']||!values.workspace)throw Error('Explicit workspace and session database required');
    const {openSessions}=await import('../src/sessions.mjs');
    const store=openSessions(values['session-db'],values.workspace);
    try{store.importLegacy(positionals[2]);console.log('Session imported');}finally{store.close();}
  }
  else if(positionals[0]==='sessions'&&['list','list-legacy'].includes(positionals[1])&&positionals.length===2){
    if(!values['session-db'])throw Error('Session database required');
    const {openSessions}=await import('../src/sessions.mjs');const store=openSessions(values['session-db'],positionals[1]==='list-legacy'?undefined:values.workspace??process.cwd());try{console.log(JSON.stringify(store.list(),null,2));}finally{store.close();}
  }
  else if(positionals[0]==='mission'){
    if(!values.workspace||!values['mission-db'])throw Error('Mission requires workspace and mission database');
    const {openMissionStore,cancelMission}=await import('../src/mission.mjs');const store=openMissionStore(values['mission-db']);
    try{
      if(positionals[1]==='list'&&positionals.length===2)console.log(JSON.stringify(store.list(values.workspace),null,2));
      else if(positionals[1]==='latest'&&positionals.length===2){const m=store.latest(values.workspace);if(!m)throw Error('No mission found');console.log(JSON.stringify(m,null,2));}
      else if(positionals[1]==='show'&&positionals.length===3){const m=store.load(values.workspace,positionals[2]);if(!m)throw Error('Unknown mission');console.log(JSON.stringify(m,null,2));}
      else if(positionals[1]==='cancel'&&positionals.length===3){
        if(!values['allow-write']){await auditDenied('native.mission.cancel');throw Error('Explicit --allow-write required');}
        console.log(JSON.stringify(await auditedOperation('native.mission.cancel',async()=>cancelMission(store,values.workspace,positionals[2])),null,2));
      }
      else throw Error('Invalid mission command');
    }finally{store.close();}
  }
  else if(positionals[0]==='github'){
    const {githubStatus,githubListPullRequests,githubViewPullRequest,githubCommentPullRequest,githubListPullRequestReviews,githubListCommitChecks,githubSummarizeCommitChecks}=await import('../src/github.mjs');
    const signal=AbortSignal.timeout(30000);
    if(positionals[1]==='status'&&positionals.length===2){
      if(!values['allow-read'])throw Error('Explicit --allow-read required');
      console.log(JSON.stringify(await auditedOperation('github.status',()=>githubStatus(values.repo,{signal})),null,2));
    }else if(positionals[1]==='pr'&&positionals[2]==='list'&&positionals.length===3){
      if(!values['allow-read'])throw Error('Explicit --allow-read required');
      console.log(JSON.stringify(await auditedOperation('github.pr.list',()=>githubListPullRequests(values.repo,{signal})),null,2));
    }else if(positionals[1]==='pr'&&positionals[2]==='view'&&positionals.length===4){
      if(!values['allow-read'])throw Error('Explicit --allow-read required');
      console.log(JSON.stringify(await auditedOperation('github.pr.view',()=>githubViewPullRequest(values.repo,Number(positionals[3]),{signal})),null,2));
    }else if(positionals[1]==='pr'&&positionals[2]==='reviews'&&positionals.length===4){
      if(!values['allow-read'])throw Error('Explicit --allow-read required');
      console.log(JSON.stringify(await auditedOperation('github.pr.reviews',()=>githubListPullRequestReviews(values.repo,Number(positionals[3]),{signal})),null,2));
    }else if(positionals[1]==='checks'&&positionals[2]==='summary'&&positionals.length===4){
      if(!values['allow-read'])throw Error('Explicit --allow-read required');
      const checks=await auditedOperation('github.checks.list',()=>githubListCommitChecks(values.repo,positionals[3],{signal}));
      const summary=githubSummarizeCommitChecks(checks);
      console.log(JSON.stringify(summary,null,2));
      if(summary.state!=='success')process.exitCode=1;
    }else if(positionals[1]==='checks'&&positionals.length===3){
      if(!values['allow-read'])throw Error('Explicit --allow-read required');
      console.log(JSON.stringify(await auditedOperation('github.checks.list',()=>githubListCommitChecks(values.repo,positionals[2],{signal})),null,2));
    }else if(positionals[1]==='pr'&&positionals[2]==='comment'&&positionals.length===5){
      if(!values['allow-write']||!process.stdin.isTTY||!process.stdout.isTTY){await auditDenied('github.pr.comment');throw Error('GitHub comment requires --allow-write and interactive terminal');}
      const {createInterface}=await import('node:readline/promises');
      const rl=createInterface({input:process.stdin,output:process.stdout});
      try{const result=await auditedOperation('github.pr.comment',async()=>{const proposal={repo:values.repo,number:Number(positionals[3]),body:positionals[4]};console.log(JSON.stringify(proposal));if(!await confirmAction(rl,'Post this comment on GitHub?',{signal}))throw Error('Comment denied');return githubCommentPullRequest(values.repo,Number(positionals[3]),positionals[4],{signal});});console.log(JSON.stringify(result,null,2));}finally{rl.close();}
    }else throw Error('Invalid github command');
  }
  else if(positionals[0]==='quota'){
    if(!values['quota-db']||!values['quota-id'])throw Error('Quota database and ID required');
    const {openQuota}=await import('../src/quota.mjs');const q=openQuota(values['quota-db']);
    try{if(positionals[1]==='init'&&positionals.length===5){q.initialize(values['quota-id'],Date.parse(positionals[2]),Date.parse(positionals[3]),Number(positionals[4]));}else if(positionals[1]!=='status'||positionals.length!==2)throw Error('Invalid quota command');console.log(JSON.stringify(q.status(values['quota-id'])));}finally{q.close();}
  }
  else if(positionals[0]==='usage' && positionals[1]==='summary' && positionals.length===2){
    if(!values['usage-db']||!values['usage-scope'])throw Error('Usage database and scope required');
    const {UsageLedger}=await import('../../../packages/persistence/src/usage.ts');
    const ledger=new UsageLedger(values['usage-db']);try{console.log(JSON.stringify(ledger.summary(values['usage-scope']),null,2));}finally{ledger.close();}
  }
  else if(positionals[0]==='team' && ['review','plan'].includes(positionals[1]) && positionals.length===3){
    if(!values['allow-read']||!values.workspace)throw Error('Explicit --allow-read and --workspace required; two agents may send file contents to provider');
    const {reviewTeam,planTeam}=await import('../src/team.mjs');
    const result=await (positionals[1]==='plan'?planTeam:reviewTeam)({inspect:opts=>auditedInspect({...opts,request:trackedRequest}),workspace:values.workspace,provider:values.provider,model:values.model,goal:positionals[2],signal:AbortSignal.timeout(120000)});
    console.log(JSON.stringify(result,null,2));process.exitCode=result.tasks.every(t=>t.state==='succeeded')?0:1;
  }
  else if(positionals[0]==='browser' && positionals[1]==='inspect' && positionals.length===3){
    if(!values['allow-browser'])throw Error('Explicit --allow-browser required');
    const {inspectPage}=await import('../src/browser.mjs');
    console.log(JSON.stringify(await auditedOperation('native.browser.inspect',()=>inspectPage(positionals[2])),null,2));
  }
  else if(positionals[0]==='mcp') {
    if(!values['allow-mcp'])throw Error('Explicit --allow-mcp required; executable runs locally');
    const [,action,...rest]=positionals;
    if(!['list','call'].includes(action)||rest.length<(action==='call'?3:1))throw Error('Invalid MCP command');
    const [tool,input,executable,...args]=action==='call'?rest:[undefined,undefined,...rest];
    const {mcpCommand}=await import('../src/mcp.mjs');
    const result=await auditedOperation('native.mcp.command',()=>mcpCommand({executable,args,tool,input:input?JSON.parse(input):{},signal:AbortSignal.timeout(20000)}));
    console.log(JSON.stringify(result,null,2));
  }
  else if(positionals[0]==='code' && positionals.length===2){
    if(!values.workspace||!values['allow-read']||!values['allow-write']||!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Code requires interactive terminal, workspace, read and write approval flags');
    const { allowTerminal, allowBrowser, mcpProfile } = buildTools(values);
    const {createInterface}=await import('node:readline/promises');
    const rl=createInterface({input:process.stdin,output:process.stdout});
    const controller=new AbortController();const cancel=()=>controller.abort();rl.on('SIGINT',cancel);process.once('SIGINT',cancel);
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(120000)]);
    try{const result=await auditedInspect({request:trackedRequest,workspace:values.workspace,provider:values.provider,model:values.model,goal:positionals[1],signal,onActivity:e=>process.stderr.write('[agent] '+JSON.stringify(e)+'\n'),onText:t=>console.log(JSON.stringify(t)),mcpProfile,approveMcp:mcpProfile?async p=>{console.log(JSON.stringify(p,null,2));return await confirmAction(rl,'Run MCP tool and send result to provider?',{signal});}:undefined,approveBrowser:allowBrowser?async p=>{console.log(JSON.stringify(p));return await confirmAction(rl,'Read this URL and send page text to the provider?',{signal});}:undefined,approveCreate:async p=>{console.log(JSON.stringify(p,null,2));return await confirmAction(rl,'Create this file?',{signal});},approveTerminal:allowTerminal?async p=>{console.log(JSON.stringify(p,null,2));return await confirmAction(rl,'Run this command with your local privileges?',{signal});}:undefined,approveEdit:async p=>{const {renderDiff}=await import('../src/diff.mjs');console.log(renderDiff(p));return await confirmAction(rl,'Apply this exact edit?',{signal});}});console.log(JSON.stringify(result));}finally{rl.close();process.removeListener('SIGINT',cancel);}
  }
  else if (positionals[0]==='inspect' && positionals.length===2) {
    if(!values['allow-read'] || !values.workspace) throw Error('Explicit --allow-read and --workspace required; file contents may be sent to the selected provider');
    const result=await auditedInspect({request:trackedRequest,workspace:values.workspace,provider:values.provider,model:values.model,goal:positionals[1],signal:AbortSignal.timeout(120000),onText:t=>process.stdout.write(t.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g,''))});
    console.log('\n'+JSON.stringify(result));
  }
  else if(positionals[0]==='audit' && positionals[1]==='list' && positionals.length===2){
    if(!values['audit-db'])throw Error('Audit database required');
    const {openAudit}=await import('../src/audit.mjs');const ledger=openAudit(values['audit-db']);try{console.log(JSON.stringify(ledger.list(),null,2));}finally{ledger.close();}
  }
  else if(positionals[0]==='terminal' && positionals[1]==='run' && positionals.length>=3){
    if(!values.workspace||!values['allow-terminal']){await auditDenied('native.terminal.run');throw Error('Explicit workspace and --allow-terminal required; command runs with local user privileges');}
    const {terminalRun}=await import('../src/terminal.mjs');
    const controller=new AbortController();const cancel=()=>controller.abort();process.once('SIGINT',cancel);
    let ledger;try{if(values['audit-db']){const {openAudit}=await import('../src/audit.mjs');ledger=openAudit(values['audit-db']);}const result=await terminalRun(values.workspace,positionals[2],positionals.slice(3),{approved:true,audit:ledger?.record,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(60000)])});console.log(JSON.stringify(result));process.exitCode=result.exitCode===0&&!result.timedOut?0:1;}finally{try{ledger?.close();}finally{process.removeListener('SIGINT',cancel);}}
  }
  else if (positionals.length===2 && positionals[0]==='terminal' && positionals[1]==='doctor') {
    const result=await terminalDiagnostic(values.workspace ?? process.cwd(),AbortSignal.timeout(10000));
    console.log(JSON.stringify(result));process.exitCode=result.exitCode===0&&!result.timedOut?0:1;
  }
  else if (positionals[0] === 'files') {
    const [,action,...args]=positionals;
    const audit=async event=>{if(!values['audit-db'])return;const {openAudit}=await import('../src/audit.mjs');const ledger=openAudit(values['audit-db']);try{await ledger.record(event);}finally{ledger.close();}};
    const tools=await workspaceTools(values.workspace ?? process.cwd(),{audit});
    const signal=AbortSignal.timeout(30000);
    let result;
    if(action==='restore' && args.length===4){
      if(!values.workspace||!values['allow-write']){await audit({id:(await import('node:crypto')).randomUUID(),actor:'cli',toolId:'native.files.restore',status:'denied',costMicros:0});throw Error('Explicit workspace and --allow-write required');}
      const {restoreWorkspaceFile}=await import('../src/restore.mjs');
      result=await restoreWorkspaceFile(values.workspace,...args,{approved:true,signal,audit});
    }
    else if(action==='replace' && args.length===3){
      if(!values.workspace||!values['allow-write']){await audit({id:(await import('node:crypto')).randomUUID(),actor:'cli',toolId:'native.files.replace',status:'denied',costMicros:0});throw Error('Explicit workspace and --allow-write required');}
      const {replaceWorkspaceFile}=await import('../src/replace.mjs');
      result=await replaceWorkspaceFile(values.workspace,...args,{approved:true,signal,audit});
    }
    else if(action==='create' && args.length===2){
      if(!values.workspace||!values['allow-write']){await audit({id:(await import('node:crypto')).randomUUID(),actor:'cli',toolId:'native.files.create',status:'denied',costMicros:0});throw Error('Explicit workspace and --allow-write required');}
      const {createWorkspaceFile}=await import('../src/create.mjs');
      result=await createWorkspaceFile(values.workspace,args[0],args[1],{approved:true,signal,audit});
    }
    else if(action==='list' && args.length===0) result=await tools.list(signal);
    else if(action==='read' && args.length===1) result=await tools.read(args[0],signal);
    else if(action==='search' && args.length===1) result=await tools.search(args[0],signal);
    else if(action==='propose' && args.length===3) result=await tools.propose(...args,signal);
    else throw Error('Invalid files command');
    console.log(JSON.stringify(result,null,2));
  }
  else if ((['chat','tui'].includes(positionals[0]) && positionals.length === 1) || (!positionals.length && wantsInterface)) {
    if(Boolean(values.session)!==Boolean(values['session-db'])) throw Error('Provide both --session and --session-db');
    let sessionArg;
    if(values.session){
      const {openSessions}=await import('../src/sessions.mjs');
      const store=openSessions(values['session-db'],values.workspace??process.cwd());
      sessionArg={store,session:store.bind(values.session,values.provider,values.model)};
    }
    try{
      const isTui = positionals[0]==='tui' || !positionals.length;
      if(isTui&&process.stdin.isTTY&&process.stdout.isTTY){
        const {runInterface}=await import('../src/interface.mjs');
        await runInterface({...buildTools(values),request:trackedRequest,provider:values.provider,model:values.model,workspace:values.workspace??process.cwd(),allowRead:values['allow-read']===true,allowWrite:values['allow-write']===true,session:sessionArg?.session,agent:opts=>auditedInspect({...opts,request:trackedRequest}),onModelSelected:async(p,m)=>{try{const {saveModel}=await import('../src/config.mjs');await saveModel(p,m);}catch{}}});
      }else await chat({request:trackedRequest,tui:isTui,provider:values.provider,model:values.model,session:sessionArg?.session});
    }finally{sessionArg?.store.close();}
  }
  else if (positionals[0] === 'ask') {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    process.once('SIGINT', cancel);
    try {
      if(Boolean(values['usage-db'])!==Boolean(values['usage-scope']))throw Error('Provide both usage options');
      let prompt = positionals[1];
      if (prompt === undefined || prompt === '-') {
        if (!process.stdin.isTTY) {
          const chunks = [];
          for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          prompt = Buffer.concat(chunks).toString('utf8');
        } else throw Error('Usage: witflag ask --provider NAME --model ID "prompt" (or pipe prompt to stdin)');
      }
      if (typeof prompt !== 'string' || !prompt.trim()) throw Error('Prompt is required');
      const images=values.image?[await (await import('../src/image.mjs')).loadImage(values.image)]:undefined;
      const usage=await trackedRequest({images,provider: values.provider, model: values.model, prompt, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]), onText: text => process.stdout.write(text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, ''))});
      process.stdout.write('\n');
      if (values.json) output({ok:true,provider:values.provider,model:values.model,usage});
    } catch (error) { const detail = error instanceof ProviderFailure && Number.isInteger(error.status) ? ` (HTTP ${error.status}: ${error.kind})` : ''; console.error(`Provider request failed${detail} or cancelled. Check provider, model and API key.`); process.exitCode = controller.signal.aborted ? 130 : 1; }
    finally { process.removeListener('SIGINT', cancel); }
  }
  else throw new Error('Unknown command. Run witflag --help.');
} catch (error) { console.error(error.message); process.exitCode = 2; }
