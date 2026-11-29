export const commitAnalyzer = '@semantic-release/commit-analyzer';

export function createReleaseConfig(hasNpmToken) {
  return {
    branches: ['main'],
    tagFormat: 'v${version}',
    plugins: [
      commitAnalyzer,
      '@semantic-release/release-notes-generator',
      ['@semantic-release/changelog', { changelogFile: 'CHANGELOG.md' }],
      ['@semantic-release/npm', { pkgRoot: 'packages/cli', npmPublish: hasNpmToken, tarballDir: 'release-artifacts' }],
      ['@semantic-release/git', { assets: ['CHANGELOG.md', 'packages/cli/package.json'],
        message: 'chore(release): ${nextRelease.version} [skip ci]\n\n${nextRelease.notes}' }],
      ['@semantic-release/github', { assets: [{ path: 'release-artifacts/*.tgz', name: 'onerouter.tgz' }] }],
    ],
  };
}

export default createReleaseConfig(Boolean(process.env.NPM_TOKEN));
