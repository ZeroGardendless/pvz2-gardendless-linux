import{createHash}from'node:crypto';import{readFile,writeFile}from'node:fs/promises';import{listModules,moduleDirectory}from'./Modules.mjs';import path from'node:path';
const output='core/BuildIdentity.js',hash=createHash('sha256');
for(const name of await listModules()){if(name===output)continue;hash.update(name+'\0');hash.update(await readFile(path.join(moduleDirectory,name)));}
const text=`// Maintained GP-Next source identity; regenerate after runtime changes.\nvar e = ${JSON.stringify(hash.digest('hex'))};\nexport {e as t};\n`;
const target=path.join(moduleDirectory,output);
if(process.argv.includes('--check')){if(await readFile(target,'utf8')!==text)throw Error('GP-Next source identity is stale. Run node scripts/gpnext/BuildIdentity.mjs.');}else await writeFile(target,text);
console.log('GP-Next source identity is current.');
