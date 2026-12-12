import {windowsVault} from './vault-windows.mjs';
import {linuxVault} from './vault-linux.mjs';
export function nativeVault(){
 if(process.platform==='win32')return windowsVault();
 if(process.platform==='linux')return linuxVault();
 throw Error('Native credential vault unsupported on this platform');
}
export const lazyVault={get:provider=>nativeVault().get(provider),set:(provider,secret)=>nativeVault().set(provider,secret),delete:provider=>nativeVault().delete(provider)};
