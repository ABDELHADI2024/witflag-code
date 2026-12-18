// Mission 08: encoding corruption guard.
// Earlier PowerShell sessions (Get-Content/Set-Content without explicit UTF-8)
// double-encoded UTF-8 sources as cp1252 (Mission 07 mojibake affected the
// task marks, activity icons, separators and arrows). This test scans the
// Desktop sources and test harnesses for the exact corrupted code-point
// sequences (listed below as hex, never as literals) and fails if any
// reappears. Repair map: fix-encoding history in the Mission 08 report.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const desktopDir = fileURLToPath(new URL("../", import.meta.url));

// Corrupted code-point sequences (cp1252 misdecodings of UTF-8 originals).
const CORRUPTED = [
  [0x00e2, 0x2013, 0x00a4], [0x00e2, 0x0152, 0x2022], [0x00e2, 0x2013, 0x00a6],
  [0x00e2, 0x2014, 0x2021], [0x00e2, 0x2014, 0x017d], [0x00e2, 0x0161, 0x2122],
  [0x00e2, 0x20ac, 0x201d], [0x00c2, 0x00b7], [0x00e2, 0x20ac, 0x2122],
  [0x00e2, 0x20ac, 0x00a6], [0x00e2, 0x0153, 0x201c], [0x00e2, 0x0153, 0x2014],
  [0x00e2, 0x2013, 0x00b6], [0x00e2, 0x2014, 0x2039], [0x00e2, 0x0160, 0x02dc],
  [0x00e2, 0x0153, 0x2022], [0x00e2, 0x2020, 0x2019],
];

function collect(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (/\.(tsx?|mjs|cjs|css|html)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test("no cp1252 double-encoding corruption in Desktop sources", () => {
  const files = [...collect(join(desktopDir, "src"), []), ...collect(join(desktopDir, "tests"), []), ...collect(join(desktopDir, "test"), [])];
  assert.ok(files.length > 10, "expected to scan the desktop sources");
  const offenders = [];
  for (const file of files) {
    const codePoints = [...readFileSync(file, "utf8")].map((c) => c.codePointAt(0));
    for (const seq of CORRUPTED) {
      for (let i = 0; i + seq.length <= codePoints.length; i++) {
        if (seq.every((cp, j) => codePoints[i + j] === cp)) { offenders.push(file + " @" + i); break; }
      }
    }
  }
  assert.deepEqual(offenders, [], "cp1252 mojibake found (run the repair map, never paste through a cp1252 console)");
});