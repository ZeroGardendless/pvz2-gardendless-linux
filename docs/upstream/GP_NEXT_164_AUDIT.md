# Official GP-Next 1.6.4 adaptation

The first version bump in this repair was only a local label change. It was not accepted as an upstream update. The implementation was subsequently compared with a newly downloaded, verified official archive before the runtime additions below were ported.

## Pin

Official repository: https://github.com/Gzh0821/pvzg_site/releases/tag/0.16.31

Asset: `pvzge-lite-0.16.31.zip`, GitHub asset ID `816771819`, updated 2026-12-01. SHA-256: `d0c57c97afb9df57974cf691bd60e9fcdfa804fcb95c40639f7eb0b92dbfefd8`. The extracted `mod-version-DalmuzFA.js` declares `1.6.4`.

The ZIP was hash-checked and its executable was extracted with the existing TauriDumper. The downloaded executable was never run. Reference files remain outside this repository in `/home/zero/gardendless-reference/gpnext-164`. Game PNG/audio resources remain our official 0.16.44-beta source; the older Lite game's assets were not installed.

## Actual changes imported

| Official source | Maintained integration |
| --- | --- |
| action-shortcuts | `runtime/ActionShortcuts.js`; old aliases are retained in `TrainerShortcuts.js` |
| settings-store additions | Native action bindings, excluded drop types, partial deck, boost pause and battle information selectors; Linux frame rate/render scale/widescreen/world-map/system-theme fields remain |
| tab-cheats | Official trainer behavior and drop filters, adapted to our components; PvP predicate and cleanup are retained |
| tab-hotkeys | Grouped recorder and dispatch, installed once and presented within our Preferences |
| tab-tools | Native plant/deck predicates, battle information and current-level export; existing Tools composition, diagnostics and local visual tools are retained |
| data-store | Current-level export and visible error feedback; additional native lazy JSON loading fixes the reported uncached-property export failure |
| hp-overlay | Enable/disable the renderer when visibility flags change |
| i18n additions | Missing 1.6.4 strings merged into existing locales; custom labels are preserved |

`GP_NEXT_164_SOURCES.json` records hashes of the source chunks used by the porting script. Additional chunks are inspectable in the pinned external reference. `Compare164.mjs` prints normalized 1.6.3/1.6.4 differences; minifier alias changes alone are not new behavior. Core patcher, JS mod-loader and cold-start source comparisons showed import/export alias changes rather than changes to their core behavior; the maintained equivalents and their Linux compatibility work are retained.

## Deliberate adaptations

- Our UI, named module graph and native Tauri bridge remain in production. No alternate hashed frontend graph is selected.
- Upstream's new Tools controls are fitted into our existing Tools/Preferences layout. Cloud controls remain in their existing host integration.
- PvP guard stops trainer modifications, blocks data edits/reloads and disables gameplay-changing tool predicates. Unknown startup mods require a clean restart; arbitrary startup JavaScript is not hot-unloaded.
- Automatic upstream GP-Next update checking is disabled by request.
- The build source identity is derived from the maintained JavaScript sources, not copied from an unrelated official binary. Native JSON paths are generated from the game actually being shipped.

This is an adapted 1.6.4 backend and our maintained presentation, not a byte-identical upstream distribution. Static/native/browser-fixture evidence must not be presented as complete real-game or authenticated PvP certification.
