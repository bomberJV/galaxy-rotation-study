// ZIP format, one regular file per entry. Stable paths, order and timestamps
// give a repeatable archive from a checkout or from a previous source export.
import {readFile, readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {crc32, deflateRawSync} from 'node:zlib';

const contentDirs=['assets','licenses','research','scripts','src','survey','tests'];
const rootFiles=['.gitattributes','.gitignore','LICENSE','NOTICE','README.md','package.json'];

async function listDirectory(root, prefix){
  const entries=await readdir(resolve(root,prefix),{withFileTypes:true});
  const files=[];
  for(const entry of entries){
    const path=prefix+'/'+entry.name;
    if(entry.name.startsWith('.') || entry.name==='__pycache__')continue;
    if(entry.isFile())files.push(path);
    else if(entry.isDirectory())files.push(...await listDirectory(root,path));
  }
  return files;
}

export async function sourceArchive(root){
  const files=[...rootFiles];
  for(const dir of contentDirs)files.push(...await listDirectory(root,dir));
  const entries=[], directory=[];
  let offset=0;
  for(const path of files.sort()){
    const name=Buffer.from('galaxy-rotation-study/'+path), data=await readFile(resolve(root,path));
    const compressed=deflateRawSync(data,{level:6}), sum=crc32(data);
    const header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);
    header.writeUInt16LE(8,8);header.writeUInt16LE(33,12);
    header.writeUInt32LE(sum,14);header.writeUInt32LE(compressed.length,18);
    header.writeUInt32LE(data.length,22);header.writeUInt16LE(name.length,26);
    const central=Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);
    header.copy(central,6,4,28);
    central.writeUInt32LE(offset,42);
    entries.push(header,name,compressed);directory.push(central,name);
    offset+=header.length+name.length+compressed.length;
  }
  const index=Buffer.concat(directory),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);
  end.writeUInt16LE(files.length,10);end.writeUInt32LE(index.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...entries,index,end]);
}

