/** Apply release-only branding. Never change identity, saves or the game version. */
import {readFile, writeFile} from 'node:fs/promises';

const tag = process.env.RELEASE_TAG || process.argv[2] || '';
// Reject an Electron bootstrap even for intermediate builds. A version match
// alone would allow an installer that fails as soon as the game window opens.
const entry = await readFile('public/assets/main/index.js', 'utf8');
if (entry.includes('__pvzBundle') || !entry.includes('System.register("chunks:///_virtual/')) {
    throw Error('Expected a standalone Cocos game bundle for the desktop host.');
}
if (!tag) { console.log('Intermediate build: existing branding retained.'); process.exit(0); }
const match = /^v(\d+)\.(\d+)\.(\d+)(?:-[A-Za-z0-9.-]+)?$/.exec(tag);
if (!match || Number(match[1]) === 0 && Number(match[2]) < 17) {
    throw Error('Community releases start at v0.17.0.');
}
const version = tag.slice(1);
const baseVersion = match.slice(1, 4).join('.');
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const config = await readJson('src-tauri/tauri.conf.json');
const pkg = await readJson('package.json');
const info = await readJson('public/app-info.json');
const cargo = await readFile('src-tauri/Cargo.toml', 'utf8');
if (pkg.version !== version || config.version !== version
    || !cargo.includes(`version = "${version}"`) || info.Version !== baseVersion) {
    throw Error(`Update package, Cargo, Tauri and official game resources to ${version} before releasing.`);
}
const product = 'PvZ2 Gardendless Community Edition';
config.productName = product;
config.app.windows[0].title = product;
await writeFile('src-tauri/tauri.conf.json', JSON.stringify(config, null, 2) + '\n');
const desktopPath = 'packaging/flatpak/com.zero.gardendless.desktop';
await writeFile(desktopPath, (await readFile(desktopPath, 'utf8')).replace(/^Name=.*$/m, `Name=${product}`));
const metadataPath = 'packaging/flatpak/com.zero.gardendless.metainfo.xml';
await writeFile(metadataPath, (await readFile(metadataPath, 'utf8')).replace(/<name>[^<]+<\/name>/, `<name>${product}</name>`));
console.log(`${product}: ${tag}; application identity preserved (${config.identifier}).`);
