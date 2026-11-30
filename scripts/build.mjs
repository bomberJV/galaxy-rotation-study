// Build a complete static HTML file with local fonts, plots, images and controls.
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {experienceMarkup, validateFrozenData} from '../src/sparc-bridge.js';
import {parseSensitivity} from '../src/sparc-sensitivity.js';
import {modules, atlases, fonts, siteOrigin} from './files.mjs';
import {sourceArchive} from './archive.mjs';

const root=fileURLToPath(new URL('../', import.meta.url));
const read=(path,encoding='utf8')=>readFile(resolve(root,path),encoding);
const dataUrl=async(path,type)=>'data:'+type+';base64,'+(await read(path,null)).toString('base64');
const [curves,fits,summary]=await Promise.all(['curves','fits','summary'].map(async stem=>
  JSON.parse(await read('research/'+stem+'.json'))));
const profiles=await read('research/profile_fits.csv');
validateFrozenData(curves,fits,summary);
const scenarios=parseSensitivity(profiles,fits,summary);
let markup=experienceMarkup(curves,fits,summary,scenarios);
let css=(await read('src/sparc-bridge.css')).replace("@import url('/home/sparc-phone-volume.css');",await read('src/sparc-phone-volume.css'));
for(const font of fonts){
  css=css.replaceAll('/home/fonts/'+font,await dataUrl('assets/fonts/'+font,'font/ttf'));
}
for(const file of atlases){
  const image=await dataUrl('assets/'+file,'image/webp');
  markup=markup.replaceAll('src="/home/'+file+'"','src="'+image+'"');
  css=css.replaceAll("url('/home/"+file+"')","url('"+image+"')");
}
markup=markup.replace('data-sample-manifest href="/projects/papers/dark-matter-2026/sample_selection.csv"',
  'data-sample-manifest download="sample_selection.csv" href="'+await dataUrl('research/sample_selection.csv','text/csv')+'"');
markup=markup.replaceAll('href="/','href="'+siteOrigin+'/');

let js='const __modules = {};\n';
for(const file of modules){
  let body=await read('src/'+file);
  const names=Array.from(body.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)/gm),m=>m[1]);
  body=body.replace(/^import\s+\{([^}]+)\}\s+from\s+'([^']+)';/gm,(_,bindings,path)=>
    'const {'+bindings+'}=__modules['+JSON.stringify(path)+'];');
  body=body.replace(/^export\s+\{[^}]+\}\s+from\s+'[^']+';\s*$/gm,'').replace(/^export /gm,'');
  // Re-rendered links should still reach the published paper and sandbox
  // when index.html is opened directly or hosted under another domain.
  body=body.replaceAll('/projects/',siteOrigin+'/projects/').replaceAll(siteOrigin+siteOrigin,siteOrigin);
  js+='__modules['+JSON.stringify('./'+file)+']=(()=>{\n'+body+'\nreturn {'+names.join(',')+'};\n})();\n';
}
new Script(js,{filename:'galaxy-rotation.js'});
const safeJson=data=>JSON.stringify(data).replaceAll('<','\\u003c');
const licenses=['NOTICE','LICENSE','licenses/CC-BY-4.0.txt','licenses/NOTICE-dark-matter-research.txt',
  'licenses/OFL-Barlow.txt','licenses/OFL-InstrumentSerif.txt'];
const notices=Object.fromEntries(await Promise.all(licenses.map(async path=>[path,await read(path)])));
const html=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Galaxy Rotation Study · Brandon Huang</title>
<meta name="description" content="Turn four observed galaxies and compare their gas speeds with models of stars, gas and dark matter.">
<link rel="canonical" href="https://brandonfhuang.com/projects/galaxy-rotation/">
<style>${css}</style>
</head>
<body data-sparc-bridge>
${markup}
<footer class="credits"><span>Designed and Built by Brandon Huang · <time datetime="2026-11-25">November 25, 2026</time></span><a data-study-source href="./source.zip" download="galaxy-rotation-study-source.zip">Download source</a><a href="https://brandonfhuang.com/#atlas">Back on Earth, trace aircraft and shipping routes on the world atlas →</a><a href="https://brandonfhuang.com/projects/" data-return-film>Explore all projects →</a></footer>
<script id="sparc-frozen" type="application/json">${safeJson({curves,fits,summary,profiles})}</script>
<script id="third-party-notices" type="application/json">${safeJson(notices)}</script>
<script>${js}</script>
</body></html>
`;
await mkdir(resolve(root,'dist'),{recursive:true});
await writeFile(resolve(root,'dist/source.zip'),await sourceArchive(root));
await writeFile(resolve(root,'dist/index.html'),html);
console.log('Built dist/index.html ('+Buffer.byteLength(html)+' bytes).');

