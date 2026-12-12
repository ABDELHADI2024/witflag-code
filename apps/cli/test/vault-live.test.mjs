import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {nativeVault} from '../src/vault.mjs';
test('native vault stores retrieves and deletes disposable credential',{skip:process.env.WITFLAG_VAULT_TEST!=='1'},async()=>{
 if(process.env.CI!=='true'||process.env.WITFLAG_DISPOSABLE_VAULT!=='1')throw Error('Disposable CI account required');
 const vault=nativeVault(),provider='gemini',secret='witflag-test-'+randomUUID(),rotated='witflag-rotated-'+randomUUID();
 try{
  await vault.set(provider,secret);assert.equal(await vault.get(provider),secret);
  // Rotation regression (LOT-03): replacing an existing vault file must
  // succeed (Windows DPAPI Replace path) and store the new value.
  await vault.set(provider,rotated);assert.equal(await vault.get(provider),rotated);
 }
 finally{await vault.delete(provider);}
 if(process.platform==='win32')assert.equal(await vault.get(provider),null);
 else await assert.rejects(vault.get(provider),/Credential vault operation failed/);
});
