const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const {
  generateReleaseNotes,
  parseForkMerges,
  findAdvisoryId,
  addSecurityFixes
} = require('./generate-release-notes');

describe('parseForkMerges', () => {
  test('returns the pull request title of fork merges only', () => {
    const log = [
      'aaa\x00Merge commit from fork\n\n[8.4] fix(security): Verify CSRF token\n\x1e',
      '\nbbb\x00Merge pull request #1 from o/branch\n\nfix: Something\n\x1e',
      '\nccc\x00Merge commit from fork\n\nfix(admin): Only accept a number\n\x1e\n'
    ].join('');

    assert.deepEqual(parseForkMerges(log), [
      { sha: 'aaa', title: '[8.4] fix(security): Verify CSRF token' },
      { sha: 'ccc', title: 'fix(admin): Only accept a number' }
    ]);
  });

  test('falls back to the subject when the merge has no body', () => {
    assert.deepEqual(parseForkMerges('aaa\x00Merge commit from fork\n\x1e'), [
      { sha: 'aaa', title: 'Merge commit from fork' }
    ]);
  });

  test('returns nothing for an empty log', () => {
    assert.deepEqual(parseForkMerges(''), []);
  });
});

describe('findAdvisoryId', () => {
  test('finds the GHSA id in a commit message', () => {
    const message = 'fix: Something\n\nServed drafts to visitors (GHSA-FHR6-243c-qcg8).\n';

    assert.equal(findAdvisoryId(message), 'GHSA-fhr6-243c-qcg8');
  });

  test('returns nothing without a GHSA id', () => {
    assert.equal(findAdvisoryId('fix: Something\n\nNo advisory here.\n'), undefined);
  });
});

describe('addSecurityFixes', () => {
  const fixes = [
    { title: 'fix: A', url: 'https://github.com/o/r/security/advisories/GHSA-aaaa-aaaa-aaaa' },
    { title: 'fix: B', url: 'https://github.com/o/r/commit/bbb' }
  ];
  const entries =
    '* fix: A in https://github.com/o/r/security/advisories/GHSA-aaaa-aaaa-aaaa\n' +
    '* fix: B in https://github.com/o/r/commit/bbb\n';

  test('adds a Security section at the top of the changes', () => {
    const body =
      "## What's Changed\n### Bug Fixes\n* fix: C by @u in url\n\n\n**Full Changelog**: x\n";

    assert.equal(
      addSecurityFixes(body, fixes),
      `## What's Changed\n### Security\n${entries}### Bug Fixes\n* fix: C by @u in url\n\n\n**Full Changelog**: x\n`
    );
  });

  test('adds to an existing Security section', () => {
    const body = "## What's Changed\n### Security\n* fix: D by @u in url\n";

    assert.equal(
      addSecurityFixes(body, fixes),
      `## What's Changed\n### Security\n${entries}* fix: D by @u in url\n`
    );
  });

  test('adds the changes heading when there are no pull requests', () => {
    const body = '**Full Changelog**: x\n';

    assert.equal(
      addSecurityFixes(body, fixes),
      `## What's Changed\n### Security\n${entries}\n**Full Changelog**: x\n`
    );
  });

  test('leaves the notes unchanged without fork merges', () => {
    const body = "## What's Changed\n### Bug Fixes\n* fix: C\n";

    assert.equal(addSecurityFixes(body, []), body);
  });
});

describe('generateReleaseNotes', () => {
  const git = (cwd, ...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd,
      encoding: 'utf8'
    }).trim();

  const mergeFromBranch = (cwd, branch, message, fixMessage = `fix on ${branch}`) => {
    git(cwd, 'checkout', '-q', '-b', branch);
    git(cwd, 'commit', '-q', '--allow-empty', '-m', fixMessage);
    git(cwd, 'checkout', '-q', 'main');
    git(cwd, 'merge', '-q', '--no-ff', '-m', message, branch);
    return git(cwd, 'rev-parse', 'HEAD');
  };

  const setupRepo = () => {
    const cwd = mkdtempSync(join(tmpdir(), 'release-notes-'));
    git(cwd, 'init', '-q', '-b', 'main');
    git(cwd, 'commit', '-q', '--allow-empty', '-m', 'Initial commit');
    const oldFix = mergeFromBranch(cwd, 'old', 'Merge commit from fork\n\nfix: Old advisory');
    git(cwd, 'tag', 'v1.0.0');
    mergeFromBranch(
      cwd,
      'new',
      'Merge commit from fork\n\nfix(security): New advisory',
      'fix(security): New advisory\n\nFixes GHSA-fhr6-243c-qcg8.'
    );
    mergeFromBranch(cwd, 'feature', 'Merge pull request #2 from o/feature\n\nfeat: Feature');
    return { cwd, oldFix };
  };

  const fakeGithub = (body) => {
    const calls = [];
    return {
      calls,
      rest: {
        repos: {
          generateReleaseNotes: async (params) => {
            calls.push(params);
            return { data: { body } };
          }
        }
      }
    };
  };

  const context = { repo: { owner: 'o', repo: 'r' } };

  test('adds fork merges since the previous tag to the generated notes', async (t) => {
    const { cwd } = setupRepo();
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const github = fakeGithub(
      "## What's Changed\n### New Features\n* feat: Feature by @u in url\n"
    );

    const body = await generateReleaseNotes({
      github,
      context,
      tag: 'v1.1.0',
      previousTag: 'v1.0.0',
      serverUrl: 'https://github.com',
      cwd
    });

    assert.deepEqual(github.calls, [
      {
        owner: 'o',
        repo: 'r',
        tag_name: 'v1.1.0',
        target_commitish: git(cwd, 'rev-parse', 'HEAD'),
        previous_tag_name: 'v1.0.0'
      }
    ]);
    assert.equal(
      body,
      "## What's Changed\n### Security\n" +
        '* fix(security): New advisory in https://github.com/o/r/security/advisories/GHSA-fhr6-243c-qcg8\n' +
        '### New Features\n* feat: Feature by @u in url\n'
    );
  });

  test('links the merge commit when the fix does not name an advisory', async (t) => {
    const { cwd, oldFix } = setupRepo();
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const github = fakeGithub('**Full Changelog**: x\n');

    const body = await generateReleaseNotes({
      github,
      context,
      tag: 'v1.1.0',
      previousTag: '',
      serverUrl: 'https://github.com',
      cwd
    });

    assert.equal(github.calls[0].previous_tag_name, undefined);
    assert.equal(
      body,
      "## What's Changed\n### Security\n" +
        `* fix: Old advisory in https://github.com/o/r/commit/${oldFix}\n` +
        '* fix(security): New advisory in https://github.com/o/r/security/advisories/GHSA-fhr6-243c-qcg8\n' +
        '\n**Full Changelog**: x\n'
    );
  });
});
