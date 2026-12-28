import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export function validateCliSbom({ manifestPath = 'package.json', sbomPath = 'witflag-cli.cdx.json', licensePath = 'LICENSE' } = {}) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const bom = JSON.parse(fs.readFileSync(sbomPath, 'utf8'));
  if (bom.bomFormat !== 'CycloneDX' || !Array.isArray(bom.components) || bom.components.length === 0) {
    throw new Error('Expected a non-empty CycloneDX components array');
  }
  if (typeof manifest.license !== 'string' || !manifest.license.trim()) {
    throw new Error('Distributable package must declare its license');
  }
  if (!fs.existsSync(licensePath) || !fs.statSync(licensePath).isFile()) {
    throw new Error('Distributable LICENSE file is missing');
  }
  const components = new Set();
  const unlicensed = [];
  for (const component of bom.components) {
    if (!component.name || !component.version) throw new Error('SBOM component is missing name or version');
    components.add(component.name);
    const licenses = component.licenses;
    const declared = Array.isArray(licenses) && licenses.some(entry =>
      (typeof entry?.license?.id === 'string' && entry.license.id.trim().length > 0) ||
      (typeof entry?.expression === 'string' && entry.expression.trim().length > 0)
    );
    if (!declared) unlicensed.push(`${component.name}@${component.version}`);
  }
  if (unlicensed.length) throw new Error(`SBOM components without declared license: ${unlicensed.join(', ')}`);
  const missing = Object.keys(manifest.dependencies ?? {}).filter(name => !components.has(name));
  if (missing.length) throw new Error(`Direct runtime dependencies missing from SBOM: ${missing.join(', ')}`);
  return { components: bom.components.length, directDependencies: Object.keys(manifest.dependencies ?? {}).length };
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'witflag-sbom-'));
  try {
    const manifestPath = path.join(dir, 'package.json');
    const sbomPath = path.join(dir, 'witflag-cli.cdx.json');
    const licensePath = path.join(dir, 'LICENSE');
    fs.writeFileSync(manifestPath, JSON.stringify({ license: 'SEE LICENSE IN LICENSE', dependencies: { example: '^1.0.0' } }));
    fs.writeFileSync(licensePath, 'test license');
    const component = { name: 'example', version: '1.0.0', licenses: [{ license: { id: 'MIT' } }] };
    fs.writeFileSync(sbomPath, JSON.stringify({ bomFormat: 'CycloneDX', components: [component] }));
    validateCliSbom({ manifestPath, sbomPath, licensePath });
    for (const invalidLicenses of [[], [{ license: { name: 'MIT' } }]]) {
      fs.writeFileSync(sbomPath, JSON.stringify({ bomFormat: 'CycloneDX', components: [{ ...component, licenses: invalidLicenses }] }));
      let rejected = false;
      try { validateCliSbom({ manifestPath, sbomPath, licensePath }); } catch (error) {
        rejected = /without declared license/.test(error.message);
      }
      if (!rejected) throw new Error('Self-test failed: component without an SPDX ID or expression was accepted');
    }
    console.log('CLI SBOM validator self-test: 3 cases passed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  const result = validateCliSbom();
  console.log(`CLI SBOM validated: ${result.components} components; ${result.directDependencies} direct runtime dependencies; all component licenses declared; LICENSE present.`);
}
