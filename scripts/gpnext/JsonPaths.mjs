import{readFile,writeFile}from'node:fs/promises';
const config=JSON.parse(await readFile('public/assets/resources/config.json','utf8'));
const paths=Object.fromEntries(Object.values(config.paths).filter(([name])=>name.startsWith('json/Objects/')||name.startsWith('json/Features/')).map(([name])=>[name.split('/').at(-1),name]));
const text='// Native resource paths from the bundled resources/config.json.\nexport const nativeJsonPaths = '+JSON.stringify(paths,null,2)+';\n',output='public/gpnext/data/NativeJsonPaths.js';
if(process.argv.includes('--check')){if(await readFile(output,'utf8')!==text)throw Error('Native JSON resource catalog is stale. Run node scripts/gpnext/JsonPaths.mjs.');}else await writeFile(output,text);
console.log(`Native JSON resource paths: ${Object.keys(paths).length} verified.`);
