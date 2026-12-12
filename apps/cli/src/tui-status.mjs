export function terminalText(value){
 return String(value??'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,256);
}
export function renderStatus({provider,model,workspace,session,turns=0}={}){
 return ['WITFLAG CLI','Provider: '+terminalText(provider),'Model: '+terminalText(model),'Workspace: '+terminalText(workspace??'not selected'),'Session: '+terminalText(session??'temporary'),'Turns: '+(Number.isSafeInteger(turns)&&turns>=0?turns:0)].join('\n');
}
