// Parse a clean release tag (vMAJOR.MINOR.PATCH) into numbers.
// Pre-release / suffixed tags (e.g. v8.0.0.rc1, v1.0.0.beta) return
// null so changelogs are generated against the previous *stable*
// release, never a pre-release of the same version.
function parseTag(name) {
  const m = /^v(\d+)\.(\d+)\.(\d+)$/.exec(name);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

// Sorting by semver — not relying on API order or string prefixes — is what
// makes minor/major jumps and patches on old stable branches all resolve
// correctly.
function previousTag(tagNames, version) {
  const target = parseTag(`v${version}`);
  if (!target) {
    throw new Error(`Invalid version '${version}', expected MAJOR.MINOR.PATCH`);
  }

  const previous = tagNames
    .map((name) => ({ name, version: parseTag(name) }))
    .filter((t) => t.version && compare(t.version, target) < 0)
    .sort((a, b) => compare(b.version, a.version))[0];

  return previous ? previous.name : '';
}

async function findPreviousTag({ github, context, version }) {
  // Repos can have hundreds of tags, so paginate.
  const tags = await github.paginate(github.rest.repos.listTags, {
    owner: context.repo.owner,
    repo: context.repo.repo,
    per_page: 100
  });

  const tag = previousTag(
    tags.map((t) => t.name),
    version
  );
  console.log(`New version: ${version}`);
  console.log(`Previous tag: ${tag || 'none'}`);
  return tag;
}

module.exports = { findPreviousTag, previousTag };
