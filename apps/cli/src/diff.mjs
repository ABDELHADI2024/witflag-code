const safe=s=>JSON.stringify(s).replace(/[\u202a-\u202e\u2066-\u2069]/g,c=>'\\u'+c.charCodeAt(0).toString(16));
export function renderDiff({path,before,after}){
 if(typeof path!=='string'||typeof before!=='string'||typeof after!=='string')throw Error('Invalid edit preview');
 if(Buffer.byteLength(before)+Buffer.byteLength(after)>2097152)throw Error('Edit preview too large');
 const a=before.split('\n'),b=after.split('\n');
 let start=0,end=0;
 while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++;
 while(end<Math.min(a.length,b.length)-start&&a[a.length-1-end]===b[b.length-1-end])end++;
 const removed=a.slice(start,a.length-end),added=b.slice(start,b.length-end);
 if(removed.length+added.length>2000)throw Error('Too many changed lines for interactive approval');
 return ['--- '+safe(path),'+++ '+safe(path),'@@ line '+(start+1)+' @@',...removed.map(s=>'- '+safe(s)),...added.map(s=>'+ '+safe(s))].join('\n');
}
