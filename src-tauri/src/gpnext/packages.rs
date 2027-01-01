//! Batched, verified Packs I/O. Never executes package code.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs,
    io::{Cursor, Read},
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};
use tauri::{Manager, WebviewWindow};

const FILE_LIMIT: usize = 20_000;
const BYTE_LIMIT: usize = 512 * 1024 * 1024;
const SINGLE_LIMIT: u64 = 64 * 1024 * 1024;
#[derive(Deserialize, Serialize)]
pub struct PackFile {
    path: String,
    base64: String,
}
#[derive(Serialize)]
pub struct Capture {
    zip: Option<String>,
    files: Vec<PackFile>,
}
#[derive(Serialize)]
pub struct InventoryEntry {
    path: String,
    fingerprint: String,
}

fn digest_valid(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c))
}
fn components(value: &str) -> Result<Vec<&str>, String> {
    if value.is_empty() || value.contains(['\\', ':', '\0']) || value.len() > 1024 {
        return Err("Invalid package path".into());
    }
    let parts: Vec<_> = value.split('/').collect();
    if parts.len() > 32
        || parts
            .iter()
            .any(|p| p.is_empty() || *p == "." || *p == "..")
    {
        return Err("Invalid package path".into());
    }
    Ok(parts)
}
fn resolve(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let mut path = root.to_owned();
    for part in components(relative)? {
        path.push(part);
        if fs::symlink_metadata(&path).is_ok_and(|m| m.file_type().is_symlink()) {
            return Err("Package symlinks are not supported".into());
        }
    }
    Ok(path)
}
fn read_limited(path: &Path, limit: u64) -> Result<Vec<u8>, String> {
    let metadata = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if !metadata.is_file() || metadata.len() > limit {
        return Err("Package entry is not a bounded regular file".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .map_err(|e| e.to_string())?
        .take(limit + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    if bytes.len() as u64 > limit {
        return Err("Package entry exceeds size limit".into());
    }
    Ok(bytes)
}
fn read_tree(root: &Path) -> Result<BTreeMap<String, Vec<u8>>, String> {
    fn walk(
        root: &Path,
        current: &Path,
        out: &mut BTreeMap<String, Vec<u8>>,
        total: &mut usize,
        depth: usize,
    ) -> Result<(), String> {
        if depth > 32 {
            return Err("Package nesting exceeds limit".into());
        }
        for entry in fs::read_dir(current).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let kind = entry.file_type().map_err(|e| e.to_string())?;
            if kind.is_symlink() {
                return Err("Package symlinks are not supported".into());
            }
            let path = entry.path();
            if kind.is_dir() {
                walk(root, &path, out, total, depth + 1)?;
            } else if kind.is_file() {
                let relative = path
                    .strip_prefix(root)
                    .map_err(|e| e.to_string())?
                    .to_str()
                    .ok_or("Package path is not UTF-8")?
                    .replace('\\', "/");
                components(&relative)?;
                if out.len() >= FILE_LIMIT {
                    return Err("Package has too many files".into());
                }
                let bytes = read_limited(&path, SINGLE_LIMIT)?;
                *total += bytes.len();
                if *total > BYTE_LIMIT {
                    return Err("Package exceeds size limit".into());
                }
                out.insert(relative, bytes);
            } else {
                return Err("Unsupported package entry".into());
            }
        }
        Ok(())
    }
    let metadata = fs::symlink_metadata(root).map_err(|e| e.to_string())?;
    if !metadata.is_dir() || metadata.file_type().is_symlink() {
        return Err("Package root is not a regular directory".into());
    }
    let mut out = BTreeMap::new();
    walk(root, root, &mut out, &mut 0, 0)?;
    Ok(out)
}
fn read_package(path: &Path) -> Result<BTreeMap<String, Vec<u8>>, String> {
    if path.is_dir() { return read_tree(path); }
    let input = read_limited(path, BYTE_LIMIT as u64)?;
    let mut archive = zip::ZipArchive::new(Cursor::new(input)).map_err(|e| e.to_string())?;
    if archive.len() > FILE_LIMIT { return Err("Package has too many ZIP entries".into()); }
    let mut files = BTreeMap::new();
    let mut total = 0;
    for index in 0..archive.len() {
        let entry = archive.by_index(index).map_err(|e| e.to_string())?;
        let name = entry.name().replace('\\', "/");
        let name = name.trim().trim_end_matches('/');
        let parts = components(name)?;
        if entry.unix_mode().is_some_and(|mode| !matches!(mode & 0o170000, 0 | 0o100000 | 0o040000)) {
            return Err("ZIP symlinks and special files are not supported".into());
        }
        if parts.iter().any(|part| part.starts_with('.') || matches!(part.to_lowercase().as_str(), "__macosx" | "thumbs.db" | "ehthumbs.db" | "ehthumbs_vista.db" | "desktop.ini" | "$recycle.bin" | "system volume information" | "icon\r")) {
            continue;
        }
        if entry.is_dir() { continue; }
        if entry.size() > SINGLE_LIMIT { return Err("ZIP entry exceeds size limit".into()); }
        let mut bytes = Vec::new();
        entry.take(SINGLE_LIMIT + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
        total += bytes.len();
        if bytes.len() as u64 > SINGLE_LIMIT || total > BYTE_LIMIT || files.insert(name.to_owned(), bytes).is_some() {
            return Err("Invalid or oversized ZIP package".into());
        }
    }
    let prefix = files.keys().next().and_then(|name| name.split_once('/')).map(|(prefix,_)| prefix.to_owned());
    if let Some(prefix) = prefix {
        let prefix = prefix + "/";
        if files.keys().all(|name| name.starts_with(&prefix)) {
            return Ok(files.into_iter().map(|(name,bytes)| (name[prefix.len()..].to_owned(),bytes)).collect());
        }
    }
    Ok(files)
}
fn snapshot_digest(files: &BTreeMap<String, Vec<u8>>) -> String {
    let mut hash = Sha256::new();
    hash.update(b"gp-next-pack-snapshot-v1\0");
    // JS Array.sort compares UTF-16 code units, including supplementary names.
    let mut ordered: Vec<_> = files.iter().collect();
    ordered.sort_by(|a, b| a.0.encode_utf16().cmp(b.0.encode_utf16()));
    for (name, bytes) in ordered {
        hash.update((name.len() as u32).to_be_bytes());
        hash.update((bytes.len() as u64).to_be_bytes());
        hash.update(name.as_bytes());
        hash.update(bytes);
    }
    format!("{:x}", hash.finalize())
}
fn encoded(files: BTreeMap<String, Vec<u8>>) -> Vec<PackFile> {
    files
        .into_iter()
        .map(|(path, bytes)| PackFile {
            path,
            base64: STANDARD.encode(bytes),
        })
        .collect()
}
fn read_installed(root: &Path, digest: &str) -> Result<Option<Vec<PackFile>>, String> {
    if !digest_valid(digest) {
        return Err("Invalid package digest".into());
    }
    let legacy = resolve(root, &format!("gp-next/installed/{digest}"))?;
    let path = if legacy.exists() { legacy } else { package_directory(root, digest)? };
    if !path.try_exists().map_err(|e| e.to_string())? {
        return Ok(None);
    }
    // The frontend verifies the same canonical digest, including during startup.
    Ok(Some(encoded(read_package(&path)?)))
}
pub(crate) fn package_directory(root: &Path, digest: &str) -> Result<PathBuf, String> {
    let index = resolve(root, "gp-next/packs/.gpn-index.json")?;
    if index.exists() {
        let data: serde_json::Value = serde_json::from_slice(&read_limited(&index, 8 * 1024 * 1024)?)
            .map_err(|e| e.to_string())?;
        if let Some(source) = data["entries"][digest].as_str() {
            validate_pack_destination(source)?;
            return resolve(root, source);
        }
    }
    let legacy = resolve(root, &format!("gp-next/installed/{digest}"))?;
    if legacy.exists() { return Ok(legacy); }
    resolve(root, &format!("gp-next/packs/.gpn-history-{digest}"))
}
fn validate_pack_destination(destination: &str) -> Result<(), String> {
    let parts = components(destination)?;
    if parts.len() != 3 || parts[..2] != ["gp-next", "packs"] {
        return Err("Package destination must be inside Packs".into());
    }
    Ok(())
}
#[cfg(test)]
fn install(root: &Path, digest: &str, input: Vec<PackFile>) -> Result<bool, String> {
    install_at(root, digest, input, None)
}
fn install_at(root: &Path, digest: &str, input: Vec<PackFile>, destination: Option<&str>) -> Result<bool, String> {
    if !digest_valid(digest) || input.len() > FILE_LIMIT {
        return Err("Invalid package snapshot".into());
    }
    let mut files = BTreeMap::new();
    let mut total = 0;
    for entry in input {
        components(&entry.path)?;
        if entry.base64.len() > (SINGLE_LIMIT as usize + 2) / 3 * 4 {
            return Err("Package entry exceeds size limit".into());
        }
        let bytes = STANDARD.decode(entry.base64).map_err(|e| e.to_string())?;
        total += bytes.len();
        if bytes.len() as u64 > SINGLE_LIMIT
            || total > BYTE_LIMIT
            || files.insert(entry.path, bytes).is_some()
        {
            return Err("Invalid or oversized package snapshot".into());
        }
    }
    for name in files.keys() {
        let parts = components(name)?;
        for index in 1..parts.len() {
            if files.contains_key(&parts[..index].join("/")) {
                return Err("Package file/directory collision".into());
            }
        }
    }
    if snapshot_digest(&files) != digest {
        return Err("Package snapshot digest mismatch".into());
    }
    let parent = resolve(root, "gp-next/packs")?;
    fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
    let fallback = format!("gp-next/packs/.gpn-history-{digest}");
    let destination = destination.unwrap_or(&fallback);
    validate_pack_destination(destination)?;
    let target = resolve(root, destination)?;
    if target.exists() {
        if snapshot_digest(&read_tree(&target)?) != digest {
            return Err("Installed snapshot failed verification".into());
        }
        return Ok(true);
    }
    let temporary = parent.join(format!(
        ".gpn-pending-{}",
        format!(
            "{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_err(|e| e.to_string())?
                .as_nanos()
        )
    ));
    fs::create_dir(&temporary).map_err(|e| e.to_string())?;
    let result = (|| {
        for (name, bytes) in &files {
            let path = resolve(&temporary, name)?;
            fs::create_dir_all(path.parent().ok_or("Missing parent")?)
                .map_err(|e| e.to_string())?;
            fs::write(path, bytes).map_err(|e| e.to_string())?;
        }
        if snapshot_digest(&read_tree(&temporary)?) != digest {
            return Err("Staged snapshot failed verification".into());
        }
        match fs::rename(&temporary, &target) {
            Ok(()) => Ok(false),
            Err(_) if target.exists() && snapshot_digest(&read_tree(&target)?) == digest => {
                Ok(true)
            }
            Err(error) => Err(error.to_string()),
        }
    })();
    if temporary.exists() {
        let _ = fs::remove_dir_all(temporary);
    }
    result
}
fn capture(root: &Path, source: &str) -> Result<Option<Capture>, String> {
    let parts = components(source)?;
    if !(matches!(source, "gp-next/patches" | "gp-next/__gpn_edits")
        || parts.len() == 3 && parts[..2] == ["gp-next", "packs"])
    {
        return Err("Source is outside local packages".into());
    }
    let path = resolve(root, source)?;
    if !path.try_exists().map_err(|e| e.to_string())? {
        return Ok(None);
    }
    if path.is_dir() {
        Ok(Some(Capture {
            zip: None,
            files: encoded(read_tree(&path)?),
        }))
    } else if path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("zip"))
    {
        Ok(Some(Capture {
            zip: Some(STANDARD.encode(read_limited(&path, BYTE_LIMIT as u64)?)),
            files: vec![],
        }))
    } else {
        Err("Expected a package folder or ZIP".into())
    }
}
fn inventory(root: &Path) -> Result<Vec<InventoryEntry>, String> {
    fn fingerprint(
        path: &Path,
        hash: &mut Sha256,
        count: &mut usize,
        depth: usize,
    ) -> Result<(), String> {
        if depth > 32 || *count >= FILE_LIMIT {
            return Err("Local package inventory exceeds limits".into());
        }
        let m = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
        *count += 1;
        if m.file_type().is_symlink() {
            return Err("Package symlinks are not supported".into());
        }
        hash.update(m.len().to_be_bytes());
        hash.update(
            m.modified()
                .map_err(|e| e.to_string())?
                .duration_since(UNIX_EPOCH)
                .map_err(|e| e.to_string())?
                .as_nanos()
                .to_be_bytes(),
        );
        if m.is_dir() {
            let mut entries = fs::read_dir(path)
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?;
            entries.sort_by_key(|entry| entry.file_name());
            for entry in entries {
                hash.update(entry.file_name().to_string_lossy().as_bytes());
                hash.update([0]);
                fingerprint(&entry.path(), hash, count, depth + 1)?;
            }
        } else if !m.is_file() {
            return Err("Unsupported local package entry".into());
        }
        Ok(())
    }
    let path = resolve(root, "gp-next/packs")?;
    if !path.exists() {
        return Ok(vec![]);
    }
    let mut result = Vec::new();
    for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry
            .file_name()
            .to_str()
            .ok_or("Package name is not UTF-8")?
            .to_owned();
        if name.starts_with('.') {
            continue;
        }
        components(&name)?;
        let ty = entry.file_type().map_err(|e| e.to_string())?;
        if !ty.is_dir()
            && !(ty.is_file()
                && entry
                    .path()
                    .extension()
                    .is_some_and(|e| e.eq_ignore_ascii_case("zip")))
        {
            continue;
        }
        let mut hash = Sha256::new();
        fingerprint(&entry.path(), &mut hash, &mut 0, 0)?;
        result.push(InventoryEntry {
            path: format!("gp-next/packs/{name}"),
            fingerprint: format!("{:x}", hash.finalize()),
        });
        if result.len() > FILE_LIMIT {
            return Err("Too many local packages".into());
        }
    }
    result.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(result)
}
fn root(window: &WebviewWindow, app: &tauri::AppHandle) -> Result<PathBuf, String> {
    super::require_game(window)?;
    app.path().app_data_dir().map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn gp_next_read_installed_pack(
    window: WebviewWindow,
    app: tauri::AppHandle,
    digest: String,
) -> Result<Option<Vec<PackFile>>, String> {
    let root = root(&window, &app)?;
    tauri::async_runtime::spawn_blocking(move || read_installed(&root, &digest))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn gp_next_install_pack(
    window: WebviewWindow,
    app: tauri::AppHandle,
    digest: String,
    files: Vec<PackFile>,
    destination: Option<String>,
) -> Result<bool, String> {
    let root = root(&window, &app)?;
    tauri::async_runtime::spawn_blocking(move || install_at(&root, &digest, files, destination.as_deref()))
        .await
        .map_err(|e| e.to_string())?
}
fn migrate_legacy(root: &Path, digest: &str, requested: &str) -> Result<String, String> {
    if !digest_valid(digest) { return Err("Invalid package digest".into()); }
    validate_pack_destination(requested)?;
    let legacy = resolve(root, &format!("gp-next/installed/{digest}"))?;
    let files = read_tree(&legacy)?;
    if snapshot_digest(&files) != digest { return Err("Legacy package failed migration verification".into()); }
    let mut destination = requested.to_owned();
    let mut target = resolve(root, &destination)?;
    if target.exists() && snapshot_digest(&read_package(&target)?) != digest {
        destination = format!("gp-next/packs/.gpn-history-{digest}");
        target = resolve(root, &destination)?;
    }
    fs::create_dir_all(resolve(root, "gp-next/packs")?).map_err(|e| e.to_string())?;
    if target.exists() {
        if snapshot_digest(&read_package(&target)?) != digest { return Err("Rollback content differs during migration".into()); }
        fs::remove_dir_all(legacy).map_err(|e| e.to_string())?;
    } else { fs::rename(legacy, target).map_err(|e| e.to_string())?; }
    Ok(destination)
}
#[tauri::command]
pub async fn gp_next_migrate_legacy_pack(
    window: WebviewWindow,
    app: tauri::AppHandle,
    digest: String,
    destination: String,
) -> Result<String, String> {
    let root = root(&window, &app)?;
    tauri::async_runtime::spawn_blocking(move || migrate_legacy(&root, &digest, &destination))
        .await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn gp_next_capture_local_pack(
    window: WebviewWindow,
    app: tauri::AppHandle,
    source: String,
) -> Result<Option<Capture>, String> {
    let root = root(&window, &app)?;
    tauri::async_runtime::spawn_blocking(move || capture(&root, &source))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn gp_next_local_package_inventory(
    window: WebviewWindow,
    app: tauri::AppHandle,
) -> Result<Vec<InventoryEntry>, String> {
    let root = root(&window, &app)?;
    tauri::async_runtime::spawn_blocking(move || inventory(&root))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    fn temporary() -> PathBuf {
        let path = std::env::temp_dir().join(format!(
            "gpnext-pack-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&path).unwrap();
        path
    }
    #[test]
    fn canonical_empty_and_roundtrip() {
        let root = temporary();
        let empty = BTreeMap::new();
        assert_eq!(
            snapshot_digest(&empty),
            "6b4a732c1fb6f9a72454c36888622037f9e9964a67d44fcac7417083a966b9db"
        );
        let files = BTreeMap::from([
            ("pack.json".into(), b"{}".to_vec()),
            ("nested/a.bin".into(), vec![0, 255, 128]),
        ]);
        let digest = snapshot_digest(&files);
        assert!(!install(&root, &digest, encoded(files.clone())).unwrap());
        assert!(install(&root, &digest, encoded(files.clone())).unwrap());
        let read = read_installed(&root, &digest).unwrap().unwrap();
        assert_eq!(read.len(), 2);
        assert_eq!(STANDARD.decode(&read[0].base64).unwrap(), vec![0, 255, 128]);
        assert_eq!(
            read_tree(&root.join("gp-next/packs").join(format!(".gpn-history-{digest}"))).unwrap(),
            files
        );
        assert!(
            !root.join("gp-next/packs").read_dir().unwrap().any(|e| e
                .unwrap()
                .file_name()
                .to_string_lossy()
                .starts_with("pending-"))
        );
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn reject_tampering_and_unsafe_paths() {
        let root = temporary();
        for path in ["../outside", "/absolute", "a//b", "a/./b", "a\\b", "C:bad"] {
            assert!(install(
                &root,
                &"a".repeat(64),
                vec![PackFile {
                    path: path.into(),
                    base64: STANDARD.encode(b"bad")
                }]
            )
            .is_err());
        }
        assert!(install(&root, &"a".repeat(64), vec![]).is_err());
        assert!(capture(&root, "gp-next/settings.json").is_err());
        assert!(read_installed(&root, "../escape").is_err());
        assert!(read_installed(&root, &"a".repeat(64)).unwrap().is_none());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn capture_and_inventory_track_changes() {
        let root = temporary();
        let pack = root.join("gp-next/packs/Example");
        fs::create_dir_all(&pack).unwrap();
        fs::write(pack.join("pack.json"), b"{}").unwrap();
        let before = inventory(&root).unwrap();
        assert_eq!(before.len(), 1);
        let captured = capture(&root, "gp-next/packs/Example").unwrap().unwrap();
        assert!(captured.zip.is_none());
        assert_eq!(captured.files.len(), 1);
        fs::write(pack.join("new.js"), b"export default 1").unwrap();
        assert_ne!(
            before[0].fingerprint,
            inventory(&root).unwrap()[0].fingerprint
        );
        assert!(capture(&root, "gp-next/patches").unwrap().is_none());
        fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn reject_symlink_packages() {
        let root = temporary();
        let external = temporary();
        fs::create_dir_all(root.join("gp-next/installed")).unwrap();
        std::os::unix::fs::symlink(
            &external,
            root.join("gp-next/installed").join("a".repeat(64)),
        )
        .unwrap();
        assert!(read_installed(&root, &"a".repeat(64)).is_err());
        fs::create_dir_all(root.join("gp-next/packs/Example")).unwrap();
        std::os::unix::fs::symlink(&external, root.join("gp-next/packs/Example/link")).unwrap();
        assert!(capture(&root, "gp-next/packs/Example").is_err());
        fs::remove_dir_all(root).unwrap();
        fs::remove_dir_all(external).unwrap();
    }
}

#[derive(Serialize)]
pub struct PackageIndexEntry {
    path: String,
    length: usize,
    sha256: String,
}
#[derive(Serialize)]
pub struct PackageIndex {
    digest: String,
    files: Vec<PackageIndexEntry>,
}
#[derive(Serialize)]
pub struct IndexedPackage {
    index: PackageIndex,
    eager: Vec<PackFile>,
}

// Validate the complete snapshot in Rust, but transfer media only when requested.
// This avoids base64-decoding hundreds of megabytes on WebKit's startup thread.
#[tauri::command]
pub async fn gp_next_read_package_index(
    window: WebviewWindow,
    app: tauri::AppHandle,
    digest: String,
) -> Result<Option<IndexedPackage>, String> {
    let root = root(&window, &app)?;
    tauri::async_runtime::spawn_blocking(move || indexed_package(&root, &digest))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn gp_next_read_package_file(
    window: WebviewWindow,
    app: tauri::AppHandle,
    digest: String,
    path: String,
    length: usize,
    sha256: String,
) -> Result<tauri::ipc::Response, String> {
    let root = root(&window, &app)?;
    tauri::async_runtime::spawn_blocking(move || {
        if !digest_valid(&digest) || !digest_valid(&sha256) || length as u64 > SINGLE_LIMIT {
            return Err("Invalid indexed package file".into());
        }
        components(&path)?;
        let directory = package_directory(&root, &digest)?;
        let bytes = if directory.is_dir() {
            read_limited(&resolve(&directory, &path)?, SINGLE_LIMIT)?
        } else {
            read_package(&directory)?.remove(&path).ok_or("Package file is missing")?
        };
        if bytes.len() != length || format!("{:x}", Sha256::digest(&bytes)) != sha256 {
            return Err("Package file differs from verified index".into());
        }
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|e| e.to_string())?
}

fn indexed_package(root: &Path, digest: &str) -> Result<Option<IndexedPackage>, String> {
    if !digest_valid(&digest) {
        return Err("Invalid package digest".into());
    }
    let directory = package_directory(root, digest)?;
    if !directory.try_exists().map_err(|e| e.to_string())? {
        return Ok(None);
    }
    let bytes = read_package(&directory)?;
    if snapshot_digest(&bytes) != digest {
        return Err("Package digest differs from stored bytes".into());
    }
    let files = bytes
        .iter()
        .map(|(path, data)| PackageIndexEntry {
            path: path.clone(),
            length: data.len(),
            sha256: format!("{:x}", Sha256::digest(data)),
        })
        .collect();
    let eager = encoded(
        bytes
            .into_iter()
            .filter(|(path, _)| {
                matches!(
                    Path::new(path).extension().and_then(|v| v.to_str()),
                    Some("json" | "json5" | "js" | "mjs" | "txt" | "css" | "html")
                )
            })
            .collect(),
    );
    Ok(Some(IndexedPackage {
        index: PackageIndex {
            digest: digest.to_owned(),
            files,
        },
        eager,
    }))
}

#[cfg(test)]
mod indexed_tests {
    use super::*;
    #[test]
    fn indexed_snapshot_verifies_and_defers_media() {
        let root = std::env::temp_dir().join(format!("gp-index-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let files = BTreeMap::from([
            ("pack.json".into(), b"{}".to_vec()),
            ("idle.png".into(), vec![1, 2, 3, 4]),
        ]);
        let digest = snapshot_digest(&files);
        install(&root, &digest, encoded(files)).unwrap();
        let result = indexed_package(&root, &digest).unwrap().unwrap();
        assert_eq!(result.index.files.len(), 2);
        assert_eq!(result.eager.len(), 1);
        assert_eq!(result.eager[0].path, "pack.json");
        fs::write(
            root.join(format!("gp-next/packs/.gpn-history-{digest}/idle.png")),
            [9],
        )
        .unwrap();
        assert!(indexed_package(&root, &digest).is_err());
        assert!(indexed_package(&root, "../bad").is_err());
        fs::remove_dir_all(root).unwrap();
    }
}

#[cfg(test)]
mod packs_layout_tests {
    use super::*;
    use std::io::Write;
    fn root() -> PathBuf {
        let path = std::env::temp_dir().join(format!("packs-layout-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos()));
        fs::create_dir_all(&path).unwrap(); path
    }
    fn files() -> BTreeMap<String,Vec<u8>> {
        BTreeMap::from([("pack.json".into(),b"{\"uuid\":\"fixture.mod\",\"version\":\"1\"}".to_vec()),("idle.png".into(),vec![1,2,255])])
    }
    #[test]
    fn primary_pack_index_and_native_migration() {
        let root = root(); let files = files(); let digest = snapshot_digest(&files);
        let legacy = resolve(&root,&format!("gp-next/installed/{digest}")).unwrap();
        fs::create_dir_all(&legacy).unwrap();
        for (name,bytes) in &files {fs::write(legacy.join(name),bytes).unwrap();}
        let destination = "gp-next/packs/fixture.mod";
        assert_eq!(migrate_legacy(&root,&digest,destination).unwrap(),destination);
        assert!(!legacy.exists());
        fs::write(root.join("gp-next/packs/.gpn-index.json"),serde_json::json!({"version":1,"entries":{digest.clone():destination}}).to_string()).unwrap();
        assert_eq!(read_package(&package_directory(&root,&digest).unwrap()).unwrap(),files);
        assert_eq!(indexed_package(&root,&digest).unwrap().unwrap().index.digest,digest);
        assert!(install_at(&root,&digest,encoded(files.clone()),Some(destination)).unwrap());
        assert!(install_at(&root,&digest,encoded(files),Some("gp-next/../escape")).is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn packs_zip_uses_the_same_unwrapped_digest() {
        let root = root(); let files = files(); let digest = snapshot_digest(&files);
        let path = root.join("Fixture.zip");
        let mut archive = zip::ZipWriter::new(fs::File::create(&path).unwrap());
        for (name,bytes) in &files {
            archive.start_file(format!("Wrapper/{name}"),zip::write::SimpleFileOptions::default()).unwrap();
            archive.write_all(bytes).unwrap();
        }
        archive.finish().unwrap();
        assert_eq!(snapshot_digest(&read_package(&path).unwrap()),digest);
        let packs = root.join("gp-next/packs"); fs::create_dir_all(&packs).unwrap();
        fs::rename(&path,packs.join("Fixture.zip")).unwrap();
        fs::write(packs.join(".gpn-index.json"),serde_json::json!({"version":1,"entries":{digest.clone():"gp-next/packs/Fixture.zip"}}).to_string()).unwrap();
        assert_eq!(indexed_package(&root,&digest).unwrap().unwrap().index.digest,digest);
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn migration_adopts_identical_source_and_preserves_a_changed_source() {
        let root=root(); let files=files(); let digest=snapshot_digest(&files);
        let legacy=resolve(&root,&format!("gp-next/installed/{digest}")).unwrap();
        let primary=root.join("gp-next/packs/fixture.mod");fs::create_dir_all(&primary).unwrap();
        for(name,bytes)in &files {fs::write(primary.join(name),bytes).unwrap();}
        for changed in [false,true] {
            fs::create_dir_all(&legacy).unwrap();for(name,bytes)in &files{fs::write(legacy.join(name),bytes).unwrap();}
            if changed {fs::write(primary.join("idle.png"),b"changed by user").unwrap();}
            let result=migrate_legacy(&root,&digest,"gp-next/packs/fixture.mod").unwrap();
            assert_eq!(result,if changed{format!("gp-next/packs/.gpn-history-{digest}")}else{"gp-next/packs/fixture.mod".into()});
            assert!(!legacy.exists());
        }
        assert_eq!(fs::read(primary.join("idle.png")).unwrap(),b"changed by user");
        fs::remove_dir_all(root).unwrap();
    }
}
