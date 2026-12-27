import {test} from 'node:test';
import assert from 'node:assert/strict';
import {githubStatus,githubListPullRequests,githubViewPullRequest,githubCommentPullRequest,parseRepo} from '../src/github.mjs';
const SECRET='FAKE-GITHUB-TOKEN-lot02-probe-51c2';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});

test('github status sends bearer token only as header and returns a field subset',async()=>{
 let url,headers;
 const transport=async(u,init)=>{url=String(u);headers=new Headers(init.headers);return json({full_name:'octo/repo',default_branch:'main',open_issues_count:3,pushed_at:'2026-01-01T00:00:00Z',html_url:'https://github.com/octo/repo',private:true,owner:{login:'octo'}});};
 const out=await githubStatus('octo/repo',{env:{GITHUB_TOKEN:SECRET},transport});
 assert.equal(url,'https://api.github.com/repos/octo/repo');
 assert.equal(headers.get('authorization'),'Bearer '+SECRET);
 assert.equal(headers.get('x-github-api-version'),'2022-11-28');
 assert.deepEqual(out,{full_name:'octo/repo',default_branch:'main',open_issues_count:3,pushed_at:'2026-01-01T00:00:00Z',html_url:'https://github.com/octo/repo'});
 assert.ok(!JSON.stringify(out).includes(SECRET));
});

test('github reads are anonymous without a token and map pull request fields',async()=>{
 const seen=[];
 const transport=async(u,init)=>{seen.push({url:String(u),headers:new Headers(init.headers)});
   if(String(u).includes('/pulls?'))return json([{number:7,title:'Fix',state:'open',head:{ref:'feat/x'},html_url:'https://github.com/o/r/pull/7',user:{login:'someone'}}]);
   return json({number:7,title:'Fix',state:'open',head:{ref:'feat/x'},base:{ref:'main'},additions:10,deletions:2,html_url:'https://github.com/o/r/pull/7'});};
 assert.deepEqual(await githubListPullRequests('o/r',{env:{},transport}),[{number:7,title:'Fix',state:'open',head_ref:'feat/x',html_url:'https://github.com/o/r/pull/7'}]);
 assert.deepEqual(await githubViewPullRequest('o/r',7,{env:{},transport}),{number:7,title:'Fix',state:'open',head_ref:'feat/x',base_ref:'main',additions:10,deletions:2,html_url:'https://github.com/o/r/pull/7'});
 assert.ok(seen.every(c=>c.headers.get('authorization')===null));
});

test('github comment without a token is refused before any transport call',async()=>{
 let called=false;
 const transport=async()=>{called=true;return json({id:1});};
 await assert.rejects(githubCommentPullRequest('o/r',7,'hello',{env:{},transport}),/token required/);
 assert.equal(called,false);
});

test('github comment posts the exact body with the bearer token',async()=>{
 let url,initSeen;
 const transport=async(u,init)=>{url=String(u);initSeen=init;return json({id:99,html_url:'https://github.com/o/r/issues/7#comment-99'});};
 const out=await githubCommentPullRequest('o/r',7,'Looks good',{env:{GH_TOKEN:SECRET},transport});
 assert.equal(url,'https://api.github.com/repos/o/r/issues/7/comments');
 assert.equal(initSeen.method,'POST');
 assert.deepEqual(JSON.parse(String(initSeen.body)),{body:'Looks good'});
 assert.equal(new Headers(initSeen.headers).get('authorization'),'Bearer '+SECRET);
 assert.deepEqual(out,{id:99,html_url:'https://github.com/o/r/issues/7#comment-99'});
});

test('github errors are generic and never echo the token or response body',async()=>{
 const transport=async()=>json({message:'bad credentials for '+SECRET},401);
 await assert.rejects(githubStatus('o/r',{env:{GITHUB_TOKEN:SECRET},transport}),(e)=>e.message==='GitHub request failed (HTTP 401)'&&!e.message.includes(SECRET));
 const down=async()=>{throw TypeError('fetch failed for '+SECRET);};
 await assert.rejects(githubStatus('o/r',{env:{GITHUB_TOKEN:SECRET},transport:down}),(e)=>e.message==='GitHub request unavailable');
});

test('github validates repo, pull number and token format before any transport call',async()=>{
 let called=false;
 const transport=async()=>{called=true;return json({});};
 for(const bad of ['noslash','a/b/c','../x','a/..','a b/c','/repo','owner/','https://github.com/o/r'])assert.throws(()=>parseRepo(bad),/Invalid repository/);
 await assert.rejects(githubViewPullRequest('o/r',0,{env:{},transport}),/Invalid pull request number/);
 await assert.rejects(githubViewPullRequest('o/r',2.5,{env:{},transport}),/Invalid pull request number/);
 await assert.rejects(githubCommentPullRequest('o/r',7,'x',{env:{GITHUB_TOKEN:SECRET+' with space'},transport}),(e)=>e.message==='Invalid credential in GITHUB_TOKEN');
 assert.equal(called,false);
});


test('github pull request listing follows bounded pagination',async()=>{
 const calls=[];
 const first=Array.from({length:100},(_,i)=>({number:i+1,title:'PR '+(i+1),state:'open',head:{ref:'feat/'+i},html_url:'https://github.com/o/r/pull/'+(i+1)}));
 const second=[{number:101,title:'PR 101',state:'open',head:{ref:'feat/101'},html_url:'https://github.com/o/r/pull/101'}];
 const transport=async(u)=>{const url=new URL(String(u));calls.push(url.searchParams.get('page'));return json(url.searchParams.get('page')==='1'?first:second);};
 const result=await githubListPullRequests('o/r',{env:{},transport});
 assert.deepEqual(calls,['1','2']);
 assert.equal(result.length,101);
 assert.equal(result[100].number,101);
});

test('github pull request listing rejects malformed pull request entries',async()=>{
 for (const malformed of [null, {}, {number:0,title:'x',state:'open',head:{ref:'main'},html_url:'https://github.com/o/r/pull/1'}, {number:1,title:'x',state:'open',head:{},html_url:'https://github.com/o/r/pull/1'}]) {
  await assert.rejects(githubListPullRequests('o/r',{env:{},transport:async()=>json([malformed])}),/Invalid GitHub response/);
 }
});

test('github pull request listing rejects malformed and over-limit pagination responses',async()=>{
 let page=0;
 const full=Array.from({length:100},(_,i)=>({number:i+1,title:'PR',state:'open',head:{ref:'main'},html_url:'https://github.com/o/r/pull/'+(i+1)}));
 const transport=async()=>{page++;return json(full);};
 await assert.rejects(githubListPullRequests('o/r',{env:{},transport}),/Too many GitHub pull requests/);
 assert.equal(page,10);
 await assert.rejects(githubListPullRequests('o/r',{env:{},transport:async()=>json({items:[]})}),/Invalid GitHub response/);
});


test('github rejects redirects without following them or leaking credentials',async()=>{
 let seen;
 const transport=async(url,init)=>{seen={url:String(url),redirect:init.redirect,authorization:new Headers(init.headers).get('authorization')};throw TypeError('redirect blocked');};
 await assert.rejects(githubStatus('o/r',{env:{GITHUB_TOKEN:SECRET},transport}),e=>e.message==='GitHub request unavailable');
 assert.equal(seen.redirect,'error');
 assert.equal(seen.authorization,'Bearer '+SECRET);
});

test('github response reader enforces the 1 MiB limit before JSON parsing',async()=>{
 let cancelled=false;
 const body=new ReadableStream({
  start(controller){controller.enqueue(new Uint8Array(1024*1024));controller.enqueue(new Uint8Array(1));},
  cancel(){cancelled=true;}
 });
 const response=new Response(body,{status:200});
 await assert.rejects(githubStatus('o/r',{env:{},transport:async()=>response}),e=>e.message==='GitHub response too large');
 assert.equal(cancelled,true);
});


test('github pull request reviews return a safe bounded summary',async()=>{
 let seen;
 const transport=async(url,init)=>{seen={url:String(url),authorization:new Headers(init.headers).get('authorization')};return json([{id:9,state:'APPROVED',user:{login:'reviewer'},submitted_at:'2026-12-27T10:00:00Z',commit_id:'a'.repeat(40),html_url:'https://github.com/o/r/pull/7#pullrequestreview-9',body:'private review body'}]);};
 const {githubListPullRequestReviews}=await import('../src/github.mjs');
 const out=await githubListPullRequestReviews('o/r',7,{env:{},transport});
 assert.equal(seen.url,'https://api.github.com/repos/o/r/pulls/7/reviews?per_page=100&page=1');
 assert.equal(seen.authorization,null);
 assert.deepEqual(out,[{id:9,user:'reviewer',state:'APPROVED',submitted_at:'2026-12-27T10:00:00Z',commit_id:'a'.repeat(40),html_url:'https://github.com/o/r/pull/7#pullrequestreview-9'}]);
 assert.ok(!JSON.stringify(out).includes('private review body'));
});

test('github check runs validate refs and return safe summaries',async()=>{
 let url;
 const transport=async(value)=>{url=String(value);return json({total_count:1,check_runs:[{name:'cli-linux',status:'completed',conclusion:'success',started_at:'2026-12-27T10:00:00Z',completed_at:'2026-12-27T10:01:00Z',html_url:'https://github.com/o/r/actions/runs/1',output:{title:'ignored'}}]});};
 const {githubListCommitChecks}=await import('../src/github.mjs');
 const out=await githubListCommitChecks('o/r','main',{env:{},transport});
 assert.equal(url,'https://api.github.com/repos/o/r/commits/main/check-runs?per_page=100&page=1');
 assert.deepEqual(out,[{name:'cli-linux',status:'completed',conclusion:'success',started_at:'2026-12-27T10:00:00Z',completed_at:'2026-12-27T10:01:00Z',html_url:'https://github.com/o/r/actions/runs/1'}]);
 for(const ref of ['../main','/main','main.lock','bad?ref']) await assert.rejects(githubListCommitChecks('o/r',ref,{env:{},transport}),/Invalid GitHub ref/);
});

test('github review and check endpoints reject malformed responses',async()=>{
 const {githubListPullRequestReviews,githubListCommitChecks}=await import('../src/github.mjs');
 await assert.rejects(githubListPullRequestReviews('o/r',7,{env:{},transport:async()=>json([{id:0,state:'APPROVED',user:{login:'x'}}])}),/Invalid GitHub response/);
 await assert.rejects(githubListCommitChecks('o/r','main',{env:{},transport:async()=>json({total_count:1,check_runs:[{name:'bad',status:'unknown'}]})}),/Invalid GitHub response/);
});
