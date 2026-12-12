import {mkdir,readFile,writeFile,rm,chmod} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=join(root,'dist','witflag-cli');
await rm(out,{recursive:true,force:true});
await mkdir(join(out,'apps','cli','bin'),{recursive:true});
const deps={};
for(const name of ['mcp','browser']){
 const p=JSON.parse(await readFile(join(root,'packages',name,'package.json'),'utf8'));
 Object.assign(deps,p.dependencies);
}
await build({entryPoints:[join(root,'apps','cli','bin','witflag.mjs')],outfile:join(out,'apps','cli','bin','witflag.mjs'),bundle:true,platform:'node',format:'esm',target:'node22',external:Object.keys(deps),logLevel:'info'});
await chmod(join(out,'apps','cli','bin','witflag.mjs'),0o755);
await writeFile(join(out,'apps','cli','package.json'),JSON.stringify({version:'0.1.0'}));
await writeFile(join(out,'package.json'),JSON.stringify({name:'witflag-cli-preview',version:'0.1.0',private:true,type:'module',bin:{witflag:'apps/cli/bin/witflag.mjs'},engines:{node:'>=22.18.0'},dependencies:deps},null,2)+'\n');
console.log(out);
