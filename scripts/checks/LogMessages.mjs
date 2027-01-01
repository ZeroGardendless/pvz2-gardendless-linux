import assert from 'node:assert/strict';
import {formatLogValue} from '../../public/gpnext/core/LogValue.js';
import {t as Logger,n as getLogs} from '../../public/gpnext/core/Logger.js';
const webkit = {name:'TypeError',message:'Missing animation class',stack:'handler@blob:example:14:10546'};
assert.equal(formatLogValue(webkit),'TypeError: Missing animation class\nhandler@blob:example:14:10546');
const normal = new Error('Already in the stack');
assert.equal(formatLogValue(normal), normal.stack);
const log = new Logger('fixture');
const original = console.error; console.error=()=>{};
try {log.error('Mod failed',webkit);}finally{console.error=original;}
assert(getLogs().at(-1).msg.includes('Missing animation class'));
assert(getLogs().at(-1).msg.includes('handler@blob:'));
const circular={};circular.self=circular;assert.doesNotThrow(()=>formatLogValue(circular));
console.log('PASS: WebKit stack-only errors retain their messages in diagnostics and GP-Next logs.');
