#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const ITCH_ROOT = path.join(ROOT, 'itch-dist');
const STAGE_DIR = path.join(ITCH_ROOT, 'web');
const ZIP_PATH = path.join(ITCH_ROOT, 'color-link-itch.zip');

function ensureExists(targetPath, label) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Missing ${label}: ${targetPath}. Run "vite build" first.`);
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function copyFilteredFiles(srcDir, dstDir, filterFn) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isFile() && filterFn(entry.name)) {
      fs.copyFileSync(srcPath, dstPath);
      count++;
    }
  }
  return count;
}

function getDirStats(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = getDirStats(full);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files++;
      bytes += fs.statSync(full).size;
    }
  }
  return { files, bytes };
}

function main() {
  ensureExists(path.join(DIST_DIR, 'index.html'), 'Vite dist/index.html');

  // Verify index.html uses relative paths for itch.io subpath hosting
  const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  if (indexHtml.includes('src="/assets/') || indexHtml.includes('href="/assets/')) {
    throw new Error('dist/index.html contains root-relative /assets/ paths! Ensure vite.config.ts sets base: "./".');
  }

  // Recreate clean staging directory
  fs.rmSync(STAGE_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGE_DIR, { recursive: true });
  if (fs.existsSync(ZIP_PATH)) {
    fs.rmSync(ZIP_PATH, { force: true });
  }

  // 1. Copy index.html
  fs.copyFileSync(path.join(DIST_DIR, 'index.html'), path.join(STAGE_DIR, 'index.html'));

  // 2. Copy Vite-bundled assets directly in dist/assets/ (.js, .css, fonts, etc.)
  const bundleCount = copyFilteredFiles(
    path.join(DIST_DIR, 'assets'),
    path.join(STAGE_DIR, 'assets'),
    () => true
  );

  // 3. Copy all 32 pixel avatars from dist/assets/avatars/*.png
  const avatarCount = copyFilteredFiles(
    path.join(DIST_DIR, 'assets', 'avatars'),
    path.join(STAGE_DIR, 'assets', 'avatars'),
    (name) => /\.(png|webp|jpg|jpeg)$/i.test(name)
  );

  // 4. Copy ONLY compressed MP3 BGM loops (skip redundant 15MB WAVs and chat screenshots)
  const bgmCount = copyFilteredFiles(
    path.join(DIST_DIR, 'assets', 'aistudio', 'BGM'),
    path.join(STAGE_DIR, 'assets', 'aistudio', 'BGM'),
    (name) => /\.mp3$/i.test(name)
  );

  if (avatarCount === 0) {
    throw new Error('No avatar PNG files found in dist/assets/avatars!');
  }
  if (bgmCount === 0) {
    throw new Error('No MP3 BGM files found in dist/assets/aistudio/BGM!');
  }

  // 5. Zip STAGE_DIR into itch-dist/color-link-itch.zip with index.html at zip root
  const pyScript = [
    'import os, sys, zipfile',
    'src, dst = sys.argv[1], sys.argv[2]',
    'with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:',
    '    for root, _, files in os.walk(src):',
    '        for f in sorted(files):',
    '            full = os.path.join(root, f)',
    '            rel = os.path.relpath(full, src).replace(os.sep, "/")',
    '            zf.write(full, rel)',
  ].join('\n');

  execFileSync('python3', ['-c', pyScript, STAGE_DIR, ZIP_PATH], { stdio: 'inherit' });

  const stageStats = getDirStats(STAGE_DIR);
  const zipSize = fs.statSync(ZIP_PATH).size;

  // 6. Copy cover image to itch-dist/color-link-cover.jpg for easy itch.io Cover Image upload
  const coverSrc = path.join(ROOT, 'src', 'assets', 'images', 'color_link_cover_clean_1796191201904.jpg');
  const coverDst = path.join(ITCH_ROOT, 'color-link-cover.jpg');
  if (fs.existsSync(coverSrc)) {
    fs.copyFileSync(coverSrc, coverDst);
  }

  console.log('\n[itch.io build] Clean package ready!');
  console.log(`  - Bundles:  ${bundleCount} files`);
  console.log(`  - Avatars:  ${avatarCount} files`);
  console.log(`  - BGM MP3:  ${bgmCount} files`);
  console.log(`  - Unpacked: ${stageStats.files} files (${formatBytes(stageStats.bytes)}) -> itch-dist/web/`);
  console.log(`  - Zip file: ${formatBytes(zipSize)} -> itch-dist/color-link-itch.zip`);
  if (fs.existsSync(coverDst)) {
    console.log(`  - Cover:    ${formatBytes(fs.statSync(coverDst).size)} -> itch-dist/color-link-cover.jpg`);
  }
  console.log('');
}

main();
