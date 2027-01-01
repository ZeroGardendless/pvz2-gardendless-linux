import ts from 'typescript';
import vm from 'node:vm';
import fs from 'node:fs/promises';
const overlay=await fs.readFile('public/gpnext/ui/Overlay.js','utf8');
const ast=ts.createSourceFile('Overlay.js',overlay,99,true,1);
const css=[];
for(const statement of ast.statements)if(ts.isVariableStatement(statement))for(const d of statement.declarationList.declarations){
 if(['te','te2','uiRefreshCss','readabilityCss'].includes(d.name.getText(ast)))css.push(vm.runInNewContext(d.initializer.getText(ast)));
}
if(css.length!==4)throw Error('Custom overlay style definitions changed');
const text=await fs.readFile('public/gpnext/ui/Translations.js','utf8');const tree=ts.createSourceFile('Translations.js',text,99,true,1);let labels;
for(const statement of tree.statements)if(ts.isVariableStatement(statement))for(const d of statement.declarationList.declarations){
 if(d.name.getText(tree)==='A'){const english=d.initializer.properties.find(p=>p.name.getText(tree)==='en');labels=vm.runInNewContext('('+english.initializer.getText(tree)+')');}
}
if(!labels)throw Error('Custom label dictionary missing');
await fs.writeFile('public/gpnext/ui/CustomPresentation.js',`// Generated from our custom UI; used by the active upstream entry.\nimport {installActiveControls} from './ActiveControls.js';\nexport const customStyles=${JSON.stringify(css.join('\n'))};\nexport const customLabels=${JSON.stringify(labels)};\nexport function installCustomPresentation(){\n installActiveControls();\n if(document.getElementById('gardendless-custom-ui'))return;\n const style=document.createElement('style');style.id='gardendless-custom-ui';style.textContent=customStyles;document.head.append(style);\n const observer=new MutationObserver(()=>{if(document.head.lastElementChild!==style)document.head.append(style);});\n observer.observe(document.head,{childList:true});\n}\n`);
