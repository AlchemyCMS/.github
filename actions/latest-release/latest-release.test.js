const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const { latestReleaseVersion, isMinorOrMajor } = require('./latest-release');

describe('latestReleaseVersion', () => {
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd,
      encoding: 'utf8'
    });

  test('returns the most recent tag without the v prefix', (t) => {
    const cwd = mkdtempSync(join(tmpdir(), 'latest-release-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    git(cwd, 'init', '-q', '-b', 'main');
    git(cwd, 'commit', '-q', '--allow-empty', '-m', 'Release v8.4.0');
    git(cwd, 'tag', 'v8.4.0');
    git(cwd, 'commit', '-q', '--allow-empty', '-m', 'Release v8.4.1');
    git(cwd, 'tag', 'v8.4.1');
    git(cwd, 'commit', '-q', '--allow-empty', '-m', 'Start development of version 8.5.0.dev');

    assert.equal(latestReleaseVersion(cwd), '8.4.1');
  });
});

describe('isMinorOrMajor', () => {
  test('is true for minor and major releases', () => {
    assert.equal(isMinorOrMajor('8.5.0'), true);
    assert.equal(isMinorOrMajor('9.0.0'), true);
  });

  test('is false for patch releases', () => {
    assert.equal(isMinorOrMajor('8.4.1'), false);
    assert.equal(isMinorOrMajor('8.4.10'), false);
  });
});
