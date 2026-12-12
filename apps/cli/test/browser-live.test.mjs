import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {inspectPage} from '../src/browser.mjs';
test('real Chromium reads local fixture',{skip:process.env.WITFLAG_BROWSER_TEST!=='1'},async()=>{
 const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<html><body><h1>Witflag browser fixture</h1></body></html>');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{const result=await inspectPage('http://127.0.0.1:'+server.address().port);assert.match(result.text,/Witflag browser fixture/);}finally{await new Promise(resolve=>server.close(resolve));}
});
