import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export function validateCliSbom({
  manifestPath = 'package.json',
  sbomPath = 'witflag-cli.cdx.json',
  lockfilePath = 'package-lock.json',
  licensePath = 'LICENSE',
} = {}) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const bom = JSON.parse(fs.readFileSync(sbomPath, 'utf8'));
  const lockfile = JSON.parse(fs.readFileSync(lockfilePath, 'utf8'));

  if (bom.bomFormat !== 'CycloneDX' || !Array.isArray(bom.components) || bom.components.length === 0) {
    throw new Error('Expected a non-empty CycloneDX components array');
  }
  if (!lockfile.packages || typeof lockfile.packages !== 'object') {
    throw new Error('Distributable package-lock.json must contain a packages map');
  }
  if (typeof manifest.license !== 'string' || !manifest.license.trim()) {
    throw new Error('Distributable package must declare its license');
  }
  if (!fs.existsSync(licensePath) || !fs.statSync(licensePath).isFile()) {
    throw new Error('Distributable LICENSE file is missing');
  }

  const componentsByName = new Map();
  const unlicensed = [];
  for (const component of bom.components) {
    if (!component.name || !component.version) {
      throw new Error('SBOM component is missing name or version');
    }
    const versions = componentsByName.get(component.name) ?? new Set();
    versions.add(component.version);
    componentsByName.set(component.name, versions);

    const licenses = component.licenses;
    const declared = Array.isArray(licenses) && licenses.some(entry =>
      (typeof entry?.license?.id === 'string' && entry.license.id.trim().length > 0) ||
      (typeof entry?.expression === 'string' && entry.expression.trim().length > 0)
    );
    if (!declared) unlicensed.push(`${component.name}@${component.version}`);
  }
  if (unlicensed.length) {
    throw new Error(`SBOM components without declared license: ${unlicensed.join(', ')}`);
  }

  const dependencies = manifest.dependencies ?? {};
  for (const name of Object.keys(dependencies)) {
    const lockEntry = lockfile.packages[`node_modules/${name}`];
    if (!lockEntry || typeof lockEntry.version !== 'string' || !lockEntry.version) {
      throw new Error(`Direct runtime dependency missing from package-lock.json: ${name}`);
    }
    if (!componentsByName.get(name)?.has(lockEntry.version)) {
      throw new Error(`Direct runtime dependency version mismatch between lockfile and SBOM: ${name}@${lockEntry.version}`);
    }
  }

  return {
    components: bom.components.length,
    directDependencies: Object.keys(dependencies).length,
  };
}

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'witflag-sbom-'));
  try {
    const manifestPath = path.join(dir, 'package.json');
    const sbomPath = path.join(dir, 'witflag-cli.cdx.json');
    const lockfilePath = path.join(dir, 'package-lock.json');
    const licensePath = path.join(dir, 'LICENSE');
    fs.writeFileSync(manifestPath, JSON.stringify({
      license: 'SEE LICENSE IN LICENSE',
      dependencies: { example: '^1.0.0' },
    }));
    fs.writeFileSync(lockfilePath, JSON.stringify({
      name: 'witflag-cli-test',
      lockfileVersion: 3,
      packages: {
        '': { name: 'witflag-cli-test', dependencies: { example: '^1.0.0' } },
        'node_modules/example': { version: '1.0.0' },
      },
    }));
    fs.writeFileSync(licensePath, 'test license');
    const component = { name: 'example', version: '1.0.0', licenses: [{ license: { id: 'MIT' } }] };
    const writeBom = value => fs.writeFileSync(sbomPath, JSON.stringify({
      bomFormat: 'CycloneDX',
      components: [value],
    }));
    const options = { manifestPath, sbomPath, lockfilePath, licensePath };

    writeBom(component);
    validateCliSbom(options);

    for (const invalidLicenses of [[], [{ license: { name: 'MIT' } }]]) {
      writeBom({ ...component, licenses: invalidLicenses });
      let rejected = false;
      try {
        validateCliSbom(options);
      } catch (error) {
        rejected = /without declared license/.test(error.message);
      }
      if (!rejected) {
        throw new Error('Self-test failed: component without an SPDX ID or expression was accepted');
      }
    }

    // Restore a valid SBOM before isolating the missing-lockfile negative case.
    writeBom(component);
    fs.writeFileSync(lockfilePath, JSON.stringify({
      lockfileVersion: 3,
      packages: { '': {} },
    }));
    let missingLockRejected = false;
    try {
      validateCliSbom(options);
    } catch (error) {
      missingLockRejected = /missing from package-lock/.test(error.message);
    }
    if (!missingLockRejected) {
      throw new Error('Self-test failed: direct dependency missing from lockfile was accepted');
    }

    fs.writeFileSync(lockfilePath, JSON.stringify({
      lockfileVersion: 3,
      packages: { '': {}, 'node_modules/example': { version: '1.0.1' } },
    }));
    writeBom(component);
    let mismatchRejected = false;
    try {
      validateCliSbom(options);
    } catch (error) {
      mismatchRejected = /version mismatch/.test(error.message);
    }
    if (!mismatchRejected) {
      throw new Error('Self-test failed: SBOM/lockfile version mismatch was accepted');
    }

    console.log('CLI SBOM validator self-test: 5 cases passed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  const result = validateCliSbom();
  console.log(
    `CLI SBOM validated: ${result.components} components; ${result.directDependencies} direct runtime dependencies; SPDX declarations present; direct dependency versions match package-lock.json; LICENSE present.`,
  );
}
