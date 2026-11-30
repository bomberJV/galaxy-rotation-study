import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

test('all five working-paper exports reproduce their pinned upstream Git blobs', async ()=>{
  const pins=[
    ['curves.json','507d3cfae47fd7d452d07fa5b83f50a7f80de139','\n',''],
    ['fits.json','16f67026f8f42fb3732371638bfd0b18cf5623f8','\n',''],
    ['summary.json','12df22cf3e65c58396c3de84c5261ef3f0e608f6','\n',''],
    ['sample_selection.csv','6f97663a0450cf3dd471fe9b5d9778b333150314','\r\n','\r\n'],
    ['profile_fits.csv','05d510d8485e99137353e5ad1a529c46568c2ae4','\r\n','\r\n']
  ];
  for(const [name,sha,eol,end] of pins){
    const source=await readFile(new URL('../research/'+name,import.meta.url),'utf8');
    const data=Buffer.from(source.replace(/\r\n/g,'\n').replace(/\n+$/,'').replace(/\n/g,eol)+end);
    const hash=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
    assert.equal(hash,sha,name);
  }
});
