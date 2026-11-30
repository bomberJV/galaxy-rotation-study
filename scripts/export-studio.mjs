// Stage the project-owned files in the layout used by the Studio host.
import {copyFile, mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {modules, atlases} from './files.mjs';

if (process.argv.length !== 3) throw new Error('Pass a staging directory as the single argument.');
const root = fileURLToPath(new URL('..', import.meta.url));
const output = resolve(process.argv[2], 'public/home');
await mkdir(output, {recursive:true});
for(const file of [...modules,'sparc-bridge.css','sparc-phone-volume.css']){
  await copyFile(resolve(root,'src',file),resolve(output,file));
}
for(const file of atlases){
  await copyFile(resolve(root,'assets',file),resolve(output,file));
}
console.log('Staged the study modules, styles and optical fields in '+output);

