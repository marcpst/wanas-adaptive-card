#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const readJson = (rel) => JSON.parse(read(rel));
const exists = (rel) => fs.existsSync(path.join(root, rel));
const problems = [];
const check = (condition, message) => { if (!condition) problems.push(message); };

const pkg = readJson("package.json");
const hacs = readJson("hacs.json");
const lock = readJson("package-lock.json");
const source = read("src/wanas-adaptive-card.js");
const dist = read("dist/wanas-adaptive-card.js");
const readme = read("README.md");
const changelog = read("CHANGELOG.md");
const license = read("LICENSE");
const notices = read("THIRD_PARTY_NOTICES.md");
const version = pkg.version;

check(pkg.name === "wanas-adaptive-card", "package.json name");
check(version === "3.8.15", "package version is 3.8.15");
check(pkg.license === "MIT", "package license is MIT");
check(!pkg.dependencies && !pkg.devDependencies && !pkg.optionalDependencies, "no npm dependencies");
check(lock.lockfileVersion >= 3, "package-lock.json present with modern lockfile");
check(lock.packages && lock.packages[""] && !lock.packages[""].dependencies && !lock.packages[""].devDependencies, "lockfile root has no dependencies");
check(lock.packages && Object.keys(lock.packages).length === 1, "lockfile contains only the root package");

const allowedHacsKeys = new Set(["name", "filename", "render_readme", "content_in_root", "zip_release", "homeassistant", "hacs", "country", "hide_default_branch", "persistent_directory"]);
check(Object.keys(hacs).every((key) => allowedHacsKeys.has(key)), "hacs.json contains only schema keys");
check(hacs.name === "WANAS Adaptive Card", "hacs.json display name");
check(hacs.filename === "wanas-adaptive-card.js", "hacs.json filename matches repository name");
check(hacs.render_readme === true, "hacs.json render_readme");
check(hacs.content_in_root !== true && hacs.zip_release !== true, "single-file dist plugin is not content_in_root or zip_release");

for (const file of [
  "README.md", "LICENSE", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md", "hacs.json", "package.json", "package-lock.json",
  "src/wanas-adaptive-card.js", "dist/wanas-adaptive-card.js",
  "tests/card_wanas_adaptive_v3_check.cjs", "tests/wanas-adaptive-v3-browser-tests.js",
  "tests/wanas-adaptive-v3-harness.html", "tests/wanas-adaptive-v3-harness.js",
  "tests/wanas-adaptive-v3-network-guard.js", "tests/wanas-adaptive-states.js",
  "tests/fixtures/unit-custom.png", "tests/fixtures/unit-custom.svg",
  "docs/screenshots/basic.png", "docs/screenshots/settings.png", "docs/screenshots/schedule.png",
  "docs/screenshots/fans.gif",
]) check(exists(file), `missing ${file}`);

check(dist === source, "dist/wanas-adaptive-card.js is byte-for-byte in sync with src");
const distFiles = fs.readdirSync(path.join(root, "dist")).filter((name) => !name.startsWith("."));
check(distFiles.length === 1 && distFiles[0] === hacs.filename, "dist contains exactly one plugin JS matching hacs.json filename");

check(source.includes(`const VERSION = "${version}";`), "source VERSION matches package version");
check(source.includes("const SCHEMA_VERSION = 4;"), "source SCHEMA_VERSION is 4");
check(source.includes('const CARD_TYPE = "wanas-adaptive-v3-card";'), "custom element name unchanged");
check(source.includes('const EDITOR_TYPE = "wanas-adaptive-v3-card-editor";'), "editor element name unchanged");
check(source.includes("customElements.define(CARD_TYPE"), "card custom element definition exists");
check(source.includes("customElements.define(EDITOR_TYPE"), "editor custom element definition exists");
check(source.includes("window.customCards.push"), "customCards registration exists");
check(source.includes("hass.callWS(") && source.includes('type: "history/history_during_period"'), "only intended read-only history WebSocket call");
check(!/\bfetch\s*\(/.test(source), "no fetch() in card source");
check(!/XMLHttpRequest|EventSource/.test(source), "no XHR/EventSource in card source");
check((source.match(/new WebSocket/g) || []).length === 0, "no raw WebSocket in card source");
check(!/\bimport\s+|\bimportScripts\s*\(/.test(source), "no external imports or importScripts");
check(!/unique_id|DEVICE_PREFIX|fallbackId|fallbackUsed|fallbackCount|Mapowanie zastępcze/.test(source), "no legacy unique_id/fallback entity mapping in card source");
check(source.includes("entry.platform !== DOMAIN || entry.device_id !== effectiveDeviceId") && source.includes("const key = entry.translation_key"), "entities resolve from display registry platform, device_id and translation_key");
check(!/\.map$/.test(distFiles.join(",")) && !fs.readdirSync(path.join(root, "dist")).some((name) => name.endsWith(".map")), "no source maps in dist");

const allowedUrls = new Set([
  "http://www.w3.org/2000/svg",
  "https://github.com/marcpst/wanas-adaptive-card#readme",
]);
for (const match of source.matchAll(/https?:\/\/[^\s"'<>)]+/g)) {
  check(allowedUrls.has(match[0]), `unexpected URL in source: ${match[0]}`);
}
const allowedPublicUrlPrefixes = [
  "https://github.com/marcpst/",
  "https://github.com/micpub/",
  "https://github.com/M1ck0/",
  "https://my.home-assistant.io/",
  "https://hacs.xyz/",
  "http://www.w3.org/",
  "https://example.com/",
  "http://example.com/",
  "http://127.0.0.1",
];

const privacyPatterns = [
  [/\/Users\//, "local user path"],
  [/\b192\.168\.\d{1,3}\.\d{1,3}\b/, "private 192.168.x.x IPv4"],
  [/\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, "private 10.x.x.x IPv4"],
  [/\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b/, "private 172.16-31.x.x IPv4"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, "email address"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key marker"],
  [/\b(?:AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/, "token-like secret"],
];
const textExts = new Set([".js", ".cjs", ".md", ".json", ".html", ".py", ".txt", ".yml", ".yaml", ".svg"]);
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name === "docs" && dir === root) {
      if (entry.name === "docs") {
        // docs/screenshots are binary images; other docs are scanned below
        walkDocs(path.join(dir, "docs"));
      }
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (textExts.has(path.extname(entry.name).toLowerCase())) {
      const rel = path.relative(root, full);
      if (rel === path.join("scripts", "validate-package.cjs") || rel === path.join("src", "wanas-adaptive-card.js") || rel === path.join("dist", "wanas-adaptive-card.js")) continue;
      const text = fs.readFileSync(full, "utf8");
      for (const [rx, label] of privacyPatterns) {
        if (rx.test(text)) problems.push(`${label} found in ${rel}`);
      }
      if (/https?:\/\//.test(text)) {
        for (const match of text.matchAll(/https?:\/\/[^\s"'<>)]+/g)) {
          const url = match[0].replace(/\\+$/g, "");
          const ok = allowedPublicUrlPrefixes.some((prefix) => url.startsWith(prefix));
          if (!ok) problems.push(`unexpected URL in ${rel}: ${url}`);
        }
      }
    }
  }
}
function walkDocs(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkDocs(full);
    else if (entry.name === "README.md") {
      const text = fs.readFileSync(full, "utf8");
      for (const [rx, label] of privacyPatterns) if (rx.test(text)) problems.push(`${label} found in ${path.relative(root, full)}`);
    }
  }
}
walk(root);

const readmeImages = [...readme.matchAll(/!\[[^\]]*\]\((docs\/screenshots\/[^)]+)\)|<img[^>]+src="(docs\/screenshots\/[^"]+)"/g)].map((m) => m[1] || m[2]);
for (const img of ["docs/screenshots/basic.png", "docs/screenshots/settings.png", "docs/screenshots/schedule.png"]) {
  check(readmeImages.includes(img), `README references ${img}`);
  const escaped = img.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  check(new RegExp(`<img[^>]+src="${escaped}"[^>]+width="240"[^>]+align="top"`).test(readme), `README top-aligns ${img} at phone width`);
}
const screenshotsSection = readme.slice(readme.indexOf("## Screenshots"), readme.indexOf("## Features"));
check(!/mobile/i.test(screenshotsSection), "README does not label screenshots as mobile");
check(readme.includes("docs/screenshots/fans.gif"), "README includes fan animation");
const gif = fs.readFileSync(path.join(root, "docs/screenshots/fans.gif"));
check(gif.length > 10000 && (gif.subarray(0, 6).toString("ascii") === "GIF87a" || gif.subarray(0, 6).toString("ascii") === "GIF89a"), "fans.gif is a GIF animation");
check(gif.readUInt16LE(6) <= 900 && gif.readUInt16LE(8) > gif.readUInt16LE(6), "fans.gif uses portrait phone dimensions");

function checkPng(rel) {
  if (!exists(rel)) return;
  const buf = fs.readFileSync(path.join(root, rel));
  check(buf.length > 1000, `${rel}: non-empty screenshot`);
  check(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), `${rel}: PNG signature`);
  let off = 8;
  let width = 0; let height = 0; let sawIhdr = false; let sawIdat = false; let sawIend = false;
  const forbidden = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    if (forbidden.has(type)) problems.push(`${rel}: metadata chunk ${type} present`);
    if (type === "IHDR") { sawIhdr = true; width = buf.readUInt32BE(off + 8); height = buf.readUInt32BE(off + 12); }
    if (type === "IDAT") sawIdat = true;
    if (type === "IEND") { sawIend = true; break; }
    off += 12 + len;
  }
  check(sawIhdr && sawIdat && sawIend, `${rel}: complete PNG structure`);
  check(width >= 200 && height >= 200 && width <= 4000 && height <= 4000, `${rel}: reasonable dimensions (${width}x${height})`);
}
for (const img of ["docs/screenshots/basic.png", "docs/screenshots/settings.png", "docs/screenshots/schedule.png"]) {
  checkPng(img);
  const buf = fs.readFileSync(path.join(root, img));
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20);
  check(width <= 900 && height > width, `${img}: portrait phone screenshot`);
}
check(gif.includes("NETSCAPE2.0"), "fans.gif contains animation loop metadata");

check(license.includes("MIT License") && license.includes("Copyright (c) 2026 Marcin Pasiut"), "LICENSE is MIT for Marcin Pasiut");
check(/^## \[3\.8\.15\]/m.test(changelog), "CHANGELOG contains [3.8.15] entry");
check(changelog.includes(`## [${version}]`), "CHANGELOG version matches package");
check(notices.includes("https://github.com/micpub/homeassistant-wanas") && notices.includes("https://github.com/M1ck0/halcyon") && notices.includes("MIT License") && notices.includes("Copyright (c) 2026 M1ck0"), "third-party notices contain upstream links and Halcyon MIT notice");
for (const needle of ["WANAS Home Assistant Integration", "Halcyon Theme", "https://github.com/micpub/homeassistant-wanas", "https://github.com/M1ck0/halcyon", "Credits & Acknowledgements", "fallbacks", "independent"]) {
  check(readme.includes(needle), `README contains required credit/scope text: ${needle}`);
}
for (const section of ["## Features", "## Requirements", "## Installation", "## Configuration", "## Troubleshooting", "## Credits & Acknowledgements"]) {
  check(readme.includes(section), `README section ${section}`);
}
check(!/official part of/i.test(readme.replace(/not an official part of/ig, "")), "README does not imply official affiliation");

if (problems.length) {
  console.error(`FAIL: ${problems.length} package check(s) failed`);
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log(`OK WANAS Adaptive Card ${version}: metadata, dist artifact, privacy patterns, screenshots metadata, docs and credits validated`);
