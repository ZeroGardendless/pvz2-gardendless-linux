import {createHotkeysTab} from '../ui/tabs/Hotkeys.js';
let controller;
export function initializeActionHotkeys(){return controller??=createHotkeysTab();}
