const { execFileSync } = require('child_process');

const FORK_MERGE_SUBJECT = 'Merge commit from fork';
const ADVISORY_ID = /GHSA(?:-[a-z0-9]{4}){3}/i;

// Merging an advisory's private fork creates a merge commit with the subject
// "Merge commit from fork" and the pull request title as body.
function parseForkMerges(log) {
  return log
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [sha, message] = entry.split('\x00');
      const [subject, ...lines] = message.trim().split('\n');
      return { sha, subject, title: lines.map((l) => l.trim()).find(Boolean) };
    })
    .filter((commit) => commit.subject === FORK_MERGE_SUBJECT)
    .map(({ sha, subject, title }) => ({ sha, title: title || subject }));
}

function findAdvisoryId(text) {
  const match = ADVISORY_ID.exec(text);
  return match ? `GHSA${match[0].slice(4).toLowerCase()}` : undefined;
}

function addSecurityFixes(body, fixes) {
  if (fixes.length === 0) {
    return body;
  }

  const entries = fixes.map(({ title, url }) => `* ${title} in ${url}\n`).join('');
  const securityHeading = /^### Security\r?\n/m;
  const changesHeading = /^## What's Changed\r?\n/m;

  if (securityHeading.test(body)) {
    return body.replace(securityHeading, (heading) => heading + entries);
  }
  if (changesHeading.test(body)) {
    return body.replace(changesHeading, (heading) => `${heading}### Security\n${entries}`);
  }
  return `## What's Changed\n### Security\n${entries}\n${body}`;
}

async function generateReleaseNotes({ github, context, tag, previousTag, serverUrl, cwd }) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  const { owner, repo } = context.repo;

  const params = {
    owner,
    repo,
    tag_name: tag,
    target_commitish: git('rev-parse', 'HEAD').trim()
  };
  if (previousTag) {
    params.previous_tag_name = previousTag;
  }

  const {
    data: { body }
  } = await github.rest.repos.generateReleaseNotes(params);

  const range = previousTag ? `${previousTag}..HEAD` : 'HEAD';
  const forkMerges = parseForkMerges(
    git('log', '--merges', '--reverse', '--format=%H%x00%B%x1e', range)
  );
  console.log(`Added ${forkMerges.length} fix(es) merged from security advisory forks`);

  // The merge commit does not name the advisory, so we rely on the fix
  // commits from the fork mentioning its GHSA id.
  const fixes = forkMerges.map(({ sha, title }) => {
    const advisoryId = findAdvisoryId(git('log', '--reverse', '--format=%B', `${sha}^1..${sha}^2`));
    const url = advisoryId
      ? `${serverUrl}/${owner}/${repo}/security/advisories/${advisoryId}`
      : `${serverUrl}/${owner}/${repo}/commit/${sha}`;
    return { title, url };
  });

  return addSecurityFixes(body, fixes);
}

module.exports = { generateReleaseNotes, parseForkMerges, findAdvisoryId, addSecurityFixes };
