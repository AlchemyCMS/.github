const { execFileSync } = require('child_process');

function latestReleaseVersion(cwd) {
  const tag = execFileSync('git', ['describe', '--tags', '--abbrev=0'], { cwd, encoding: 'utf8' });
  return tag.trim().replace(/^v/, '');
}

// The release flow always produces clean X.Y.Z tags, so a zero patch
// component means this is a minor or major release.
function isMinorOrMajor(version) {
  return version.split('.')[2] === '0';
}

module.exports = { latestReleaseVersion, isMinorOrMajor };
