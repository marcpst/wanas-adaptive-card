#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const srcPath = path.join(root, "src", "wanas-adaptive-card.js");
const distDir = path.join(root, "dist");
const distPath = path.join(distDir, "wanas-adaptive-card.js");
const source = fs.readFileSync(srcPath, "utf8");

const required = [
  [`const VERSION = "${pkg.version}";`, "version constant matches package.json"],
  ['const SCHEMA_VERSION = 4;', "schema version is 4"],
  ['const CARD_TYPE = "wanas-adaptive-v3-card";', "custom element name is preserved"],
  ['const EDITOR_TYPE = "wanas-adaptive-v3-card-editor";', "editor element name is preserved"],
  ["customElements.define(CARD_TYPE", "card custom element registration"],
  ["customElements.define(EDITOR_TYPE", "editor custom element registration"],
];
for (const [needle, label] of required) {
  if (!source.includes(needle)) throw new Error(`Build check failed: ${label}`);
}

fs.mkdirSync(distDir, { recursive: true });
fs.writeFileSync(distPath, source);
console.log(`Built dist/wanas-adaptive-card.js (${Buffer.byteLength(source)} bytes, version ${pkg.version}, schema 4)`);
