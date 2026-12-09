const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const { readVersion, nextVersion } = require('./next-version');

describe('readVersion', () => {
  const versionFile = (t, content) => {
    const dir = mkdtempSync(join(tmpdir(), 'next-version-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const path = join(dir, 'version.rb');
    writeFileSync(path, content);
    return path;
  };

  test('reads the VERSION constant', (t) => {
    const path = versionFile(
      t,
      'module Alchemy\n  VERSION = "8.5.0.dev"\n\n  def self.version\n    VERSION\n  end\nend\n'
    );

    assert.equal(readVersion(path), '8.5.0.dev');
  });

  test('fails without a VERSION constant', (t) => {
    const path = versionFile(t, 'module Alchemy\nend\n');

    assert.throws(() => readVersion(path), /No VERSION = "x.y.z" found/);
  });
});

describe('nextVersion', () => {
  test('release strips the pre-release suffix', () => {
    assert.equal(nextVersion('8.0.0.dev', 'release'), '8.0.0');
    assert.equal(nextVersion('8.0.0.rc1', 'release'), '8.0.0');
    assert.equal(nextVersion('8.0.0.a', 'release'), '8.0.0');
    assert.equal(nextVersion('8.4.3', 'release'), '8.4.3');
  });

  test('patch bumps the patch version', () => {
    assert.equal(nextVersion('8.4.3', 'patch'), '8.4.4');
    assert.equal(nextVersion('1.2.9', 'patch'), '1.2.10');
  });

  test('minor bumps the minor version', () => {
    assert.equal(nextVersion('8.4.3', 'minor'), '8.5.0');
    assert.equal(nextVersion('8.5.0.dev', 'minor'), '8.6.0');
  });

  test('major bumps the major version', () => {
    assert.equal(nextVersion('8.4.3', 'major'), '9.0.0');
  });

  test('dev starts the next minor development version', () => {
    assert.equal(nextVersion('8.4.0', 'dev'), '8.5.0.dev');
    assert.equal(nextVersion('8.9.2', 'dev'), '8.10.0.dev');
  });

  test('rejects unknown bumps', () => {
    assert.throws(() => nextVersion('8.4.3', 'huge'), /Invalid bump 'huge'/);
  });

  test('rejects versions that are not MAJOR.MINOR.PATCH', () => {
    assert.throws(() => nextVersion('8.4', 'patch'), /Invalid version '8.4'/);
  });
});
