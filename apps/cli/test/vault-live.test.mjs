import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {nativeVault} from '../src/vault.mjs';
test('native vault stores retrieves and deletes disposable credential',{skip:process.env.WITFLAG_VAULT_TEST!=='1'},async()=>{
 if(process.env.CI!=='true'||process.env.WITFLAG_DISPOSABLE_VAULT!=='1')throw Error('Disposable CI account required');
 const vault=nativeVault(),provider='gemini',secret='witflag-test-'+randomUUID();
 try{await vault.set(provider,secret);assert.equal(await vault.get(provider),secret);}
 finally{await vault.delete(provider);}
 if(process.platform==='win32')assert.equal(await vault.get(provider),null);
 else await assert.rejects(vault.get(provider),/Credential vault operation failed/);
});
