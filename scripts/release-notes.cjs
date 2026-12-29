#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const version = process.argv[2];
if (!version) {
  console.error("Usage: node scripts/release-notes.cjs <version>");
  process.exit(1);
}
const changelog = fs.readFileSync(path.join(__dirname, "..", "CHANGELOG.md"), "utf8");
const marker = `## [${version}]`;
const start = changelog.indexOf(marker);
if (start < 0) {
  console.error(`No CHANGELOG entry for ${version}`);
  process.exit(1);
}
const after = changelog.slice(start);
const next = after.slice(1).search(/^## \[/m);
const section = (next < 0 ? after : after.slice(0, next + 1)).trim() + "\n";
process.stdout.write(section);
