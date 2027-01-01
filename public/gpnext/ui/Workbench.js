const workbenchStyles = `
@font-face { font-family: "Google Sans Flex"; src: url("/launcher/fonts/GoogleSansFlex-latin.woff2") format("woff2"); font-style: normal; font-weight: 100 900; font-display: swap; }
#gp-overlay {
  --gp-accent-rgb: 166,211,148;
  --gp-panel-rgb: 20,22,20; --gp-surface-rgb: 27,29,27;
  --gp-raised-rgb: 35,38,35; --gp-control-rgb: 16,18,16;
  --gp-text-primary: #e8ebe6; --gp-text-secondary: #bbc2b7; --gp-text-muted: #949d8e;
  --gp-ui-border: rgba(230,237,224,.10);
  --gp-ui-radius: 12px; --gp-font-ui: "Google Sans Flex", "GP Noto Sans SC", system-ui, sans-serif;
  width: var(--gp-overlay-width,min(880px,88vw)); min-width: 0;
  color: var(--gp-text-primary); background: rgba(var(--gp-panel-rgb),var(--gp-overlay-opacity,.97)) !important;
  border-inline-end: 1px solid var(--gp-ui-border); box-shadow: none;
  backdrop-filter: none; -webkit-backdrop-filter: none;
  font-family: var(--gp-font-ui); font-size: 14px; font-variant-numeric: tabular-nums;
}
#gp-overlay .gp-header { min-height: 64px; padding: 12px 20px; background: transparent; border-bottom: 1px solid var(--gp-ui-border); }
#gp-overlay .gp-logo { font-size: 18px; font-weight: 500; letter-spacing: 0; }
#gp-overlay .gp-status { color: var(--gp-text-muted); font-size: 12px; }
#gp-overlay .gp-tab-navigation { padding: 8px 12px; background: transparent; }
#gp-overlay .gp-tabs { gap: 4px; }
#gp-overlay .gp-tab { min-height: 36px; padding: 8px 12px; border-radius: 8px; font-weight: 500; color: var(--gp-text-secondary); }
#gp-overlay .gp-tab.gp-tab-active { color: rgb(var(--gp-accent-rgb)); background: rgba(var(--gp-accent-rgb),.09); border-color: transparent; box-shadow: none; }
#gp-overlay .gp-content { padding: 20px; background: transparent; }
#gp-overlay .gp-page-body, #gp-overlay .gp-section-body { gap: 12px; }
#gp-overlay .gp-section { padding: 16px; margin-bottom: 16px; background: rgba(var(--gp-surface-rgb),.72); border-color: var(--gp-ui-border); border-radius: 12px; }
#gp-overlay .gp-section-title { min-height: 32px; padding: 0 0 12px; margin: 0 0 12px; color: var(--gp-text-primary); font-weight: 500; font-size: 14px; }
#gp-overlay .gp-btn { min-height: 36px; padding: 8px 12px; border-radius: 8px; background: rgb(var(--gp-raised-rgb)); border-color: var(--gp-ui-border); color: var(--gp-text-primary); font-size: 13px; font-weight: 500; box-shadow: none; transition: background-color 140ms cubic-bezier(.2,0,0,1), color 140ms cubic-bezier(.2,0,0,1), transform 140ms cubic-bezier(.2,0,0,1); }
#gp-overlay .gp-btn:hover { background: rgba(var(--gp-accent-rgb),.12); border-color: var(--gp-ui-border); box-shadow: none; }
#gp-overlay .gp-btn:active:not(:disabled) { transform: translateY(1px); }
#gp-overlay .gp-btn-danger { background: rgba(225,110,105,.10); color: #f0b1ab; }
#gp-overlay .gp-btn-row { gap: 8px; flex-wrap: wrap; }
#gp-overlay .gp-input, #gp-overlay .gp-select, #gp-overlay select, #gp-overlay textarea { min-height: 36px; padding: 8px 12px; border-radius: 8px; background: rgba(var(--gp-control-rgb),.8); border-color: var(--gp-ui-border); color: var(--gp-text-primary); }
#gp-overlay .gp-input:focus, #gp-overlay select:focus { border-color: rgb(var(--gp-accent-rgb)); box-shadow: none; }
#gp-overlay .gp-list-item, #gp-overlay .gp-pack-card { padding: 16px; gap: 12px; background: transparent; border-color: var(--gp-ui-border); border-radius: 8px; }
#gp-overlay .gp-pack-name, #gp-overlay .gp-mod-name { font-weight: 500; }
#gp-overlay .gp-pack-thumb { border-radius: 8px; }
#gp-overlay .gp-badge { font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 4px; text-transform: none; letter-spacing: 0; }
#gp-overlay .gp-muted, #gp-overlay .gp-desc, #gp-overlay .gp-pack-description { color: var(--gp-text-muted); line-height: 1.5; }
#gp-overlay .gp-footer { min-height: 48px; padding: 12px 20px; background: transparent; color: var(--gp-text-muted); border-top-color: var(--gp-ui-border); }
#gp-overlay .gp-appearance-toggle, #gp-overlay .gp-appearance-color-row, #gp-overlay .gp-appearance-range { padding: 12px; gap: 16px; border-radius: 8px; background: transparent; border-color: var(--gp-ui-border); }
#gp-overlay .gp-appearance-toggle { display: grid; grid-template-columns: 24px minmax(0,1fr); align-items: center; }
#gp-overlay .gp-appearance-toggle > span { text-align: start; }
#gp-overlay input[type="checkbox"] { box-shadow: none; border-radius: 5px; }
#gp-overlay input[type="checkbox"]:checked { box-shadow: none; }
#gp-overlay button:focus-visible, #gp-overlay input:focus-visible, #gp-overlay summary:focus-visible { outline: 2px solid rgb(var(--gp-accent-rgb)); outline-offset: 3px; }
.gp-command-dialog { border-radius: 16px; background: #202320; border: 1px solid rgba(230,237,224,.14); box-shadow: 0 16px 48px #0006; }
.gp-command-search { border-radius: 8px; }
.gp-command-search:focus { box-shadow: none; }
#gp-overlay .gp-data-expanded { border-radius: 12px; }
#gp-overlay.gp-compact-ui .gp-content { padding: 12px; }
#gp-overlay.gp-compact-ui .gp-section { padding: 12px; }
#gp-overlay.gp-compact-ui .gp-list-item { padding: 12px; }
@media(max-width:640px) {
 #gp-overlay { width: 100vw; max-width: 100vw; }
 #gp-overlay .gp-content { padding: 12px; }
 #gp-overlay .gp-header { padding: 12px 16px; }
 #gp-overlay .gp-section { padding: 12px; }
 #gp-overlay .gp-tab { padding-inline: 12px; }
 #gp-overlay .gp-list-item { padding: 12px; }
 #gp-overlay .gp-btn { min-height: 40px; }
}
@media(prefers-reduced-motion:reduce) {
 #gp-overlay *, .gp-command-dialog { transition: none !important; animation: none !important; }
}
`;
export {
  workbenchStyles
};
