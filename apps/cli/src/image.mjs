import {open,lstat} from 'node:fs/promises';
export async function loadImage(path){
 const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.size>2097152||st.size<12)throw Error('Invalid image file');
 const h=await open(path,'r');try{
 const before=await h.stat();if(before.ino!==st.ino||before.dev!==st.dev||!before.isFile())throw Error('Image changed');
 const buf=Buffer.alloc(2097153);let offset=0;
 while(offset<buf.length){const {bytesRead}=await h.read(buf,offset,buf.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
 const after=await h.stat();if(offset>2097152||offset!==st.size||after.mtimeMs!==st.mtimeMs||after.size!==st.size)throw Error('Image changed or too large');
 const data=buf.subarray(0,offset);
 const mediaType=data.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))?'image/png':data.subarray(0,3).equals(Buffer.from('ffd8ff','hex'))?'image/jpeg':data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'?'image/webp':null;
 if(!mediaType)throw Error('Unsupported image format');return {mediaType,data:data.toString('base64')};
 }finally{await h.close();}
}
