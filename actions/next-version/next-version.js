const { readFileSync } = require('fs');

function readVersion(versionFile) {
  const match = /VERSION\s*=\s*"([^"]+)"/.exec(readFileSync(versionFile, 'utf8'));
  if (!match) {
    throw new Error(`No VERSION = "x.y.z" found in ${versionFile}`);
  }
  return match[1];
}

function nextVersion(current, bump) {
  // Strip any pre-release suffix (e.g., .alpha, .beta, .rc1, .a, .b, .c, .dev)
  const base = current.replace(/\.[a-zA-Z][a-zA-Z0-9]*$/, '');
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(base);
  if (!match) {
    throw new Error(`Invalid version '${current}', expected MAJOR.MINOR.PATCH`);
  }
  const [major, minor, patch] = match.slice(1).map(Number);

  switch (bump) {
    case 'release':
      return base;
    case 'patch':
      return `${major}.${minor}.${patch + 1}`;
    case 'minor':
      return `${major}.${minor + 1}.0`;
    case 'major':
      return `${major + 1}.0.0`;
    case 'dev':
      return `${major}.${minor + 1}.0.dev`;
    default:
      throw new Error(`Invalid bump '${bump}', expected release, patch, minor, major or dev`);
  }
}

module.exports = { readVersion, nextVersion };
