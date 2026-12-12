export async function inspectPage(url,{open}={}){
 const target=new URL(url);
 if(!['http:','https:'].includes(target.protocol)||target.username||target.password)throw Error('Invalid browser URL');
 const policy={capabilities:['browser.navigate','network.request'],allowedOrigins:[target.origin]};
 const factory=open??(await import('../../../packages/browser/src/index.ts')).BrowserSession.open;
 const session=await factory(policy,async(action,actor)=>actor==='human'&&action.kind==='navigate'&&action.url===target.href);
 try{
  await session.act({kind:'navigate',url:target.href},'human');
  return {url:target.href,text:await session.text(),errors:session.errorSummary()};
 }finally{await session.close();}
}
