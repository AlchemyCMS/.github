const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const { findPreviousTag, previousTag } = require('./find-previous-tag');

describe('previousTag', () => {
  const tags = ['v7.4.16', 'v8.0.0', 'v8.0.0.rc1', 'v8.3.12', 'v8.4.2', 'v8.4.3', 'v9.0.0.dev'];

  test('returns the previous patch release', () => {
    assert.equal(previousTag(tags, '8.4.4'), 'v8.4.3');
  });

  test('returns the last release of the previous minor version', () => {
    assert.equal(previousTag(tags, '8.5.0'), 'v8.4.3');
  });

  test('returns the last release of the previous major version', () => {
    assert.equal(previousTag(tags, '9.0.0'), 'v8.4.3');
  });

  test('returns the previous patch on an old stable branch', () => {
    assert.equal(previousTag(tags, '8.3.13'), 'v8.3.12');
  });

  test('ignores pre-release tags', () => {
    assert.equal(previousTag(tags, '8.0.1'), 'v8.0.0');
    assert.equal(previousTag(['v8.0.0.rc1', 'v7.4.16'], '8.0.0'), 'v7.4.16');
  });

  test('compares numerically, not as strings', () => {
    assert.equal(previousTag(['v1.9.0', 'v1.10.0', 'v1.2.0'], '1.11.0'), 'v1.10.0');
  });

  test('returns an empty string without a previous release', () => {
    assert.equal(previousTag(['v1.0.0'], '1.0.0'), '');
    assert.equal(previousTag([], '1.0.0'), '');
  });

  test('rejects versions that are not MAJOR.MINOR.PATCH', () => {
    assert.throws(() => previousTag(tags, '8.4'), /Invalid version '8.4'/);
    assert.throws(() => previousTag(tags, '8.4.0.dev'), /Invalid version/);
  });
});

describe('findPreviousTag', () => {
  test('selects from all tags of the repository', async () => {
    const calls = [];
    const listTags = () => {};
    const github = {
      rest: { repos: { listTags } },
      paginate: async (method, params) => {
        calls.push({ method, params });
        return [{ name: 'v8.4.2' }, { name: 'v8.4.3' }];
      }
    };
    const context = { repo: { owner: 'o', repo: 'r' } };

    assert.equal(await findPreviousTag({ github, context, version: '8.4.4' }), 'v8.4.3');
    assert.deepEqual(calls, [
      { method: listTags, params: { owner: 'o', repo: 'r', per_page: 100 } }
    ]);
  });
});
