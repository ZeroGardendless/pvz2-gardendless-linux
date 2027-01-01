// Both intermediate builds and releases must use the restored resource bundle.
// Generate the GP-Next identity last, after all runtime modules have been written.
import {execFileSync} from 'node:child_process';

for (const script of [
  'launcher/GameMetadata', 'launcher/SaveCatalog', 'launcher/ReleaseNotes',
  'gpnext/JsonPaths', 'launcher/AssetRevision', 'launcher/RenderCatalog',
  'aurum/Bundle', 'ui/BuildIcons', 'gpnext/BuildIdentity',
]) {
  execFileSync(process.execPath, [`scripts/${script}.mjs`], {stdio: 'inherit'});
}
