import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';

const typecheckTargets = {
  'apps/web': ['packages/core', 'packages/db', 'packages/server', 'packages/ui'],
  'packages/cli': ['packages/core', 'packages/db', 'packages/server'],
  'packages/core': [],
  'packages/db': ['packages/core'],
  'packages/server': ['packages/core', 'packages/db'],
  'packages/ui': [],
};

export function checksForChanges(files) {
  const hasMatch = (paths, patterns) => paths.some((file) => patterns.some((pattern) => posix.matchesGlob(file, pattern)));
  const paths = files ?? [];
  const sources = paths.filter((file) => !posix.matchesGlob(file, '**/*.test.ts'));
  const changed = (...patterns) => hasMatch(paths, patterns);
  const sourceChanged = (...patterns) => hasMatch(sources, patterns);
  const fullCi = files === null || changed(
    '.github/workflows/ci.yml', '.npmrc', '.nvmrc', 'eslint.config.mjs', 'package.json', 'pnpm-lock.yaml',
    'pnpm-workspace.yaml', 'tsconfig*.json', 'turbo.json', 'vitest.config.ts', 'scripts/{ci-scope,ci-run}.mjs',
  );
  const fullRelease = files === null || changed('.github/workflows/release-verification.yml', 'scripts/ci-scope.mjs');
  const webChecks = 'apps/web/{e2e/**,playwright*.ts}';
  const appPaths = paths.filter((file) => posix.matchesGlob(file, 'apps/web/**') && !posix.matchesGlob(file, webChecks));
  const ui = sourceChanged('packages/ui/**');
  const web = appPaths.some((file) => !posix.matchesGlob(file, '**/*.test.ts'));
  const backend = sourceChanged('packages/{core,db,server}/**');
  const packageConfig = changed('.npmrc', '.nvmrc', 'LICENSE', 'package.json', 'pnpm-*.yaml', 'tsconfig.base.json', 'turbo.json');
  const releaseSources = sources.filter((file) => !posix.matchesGlob(file, '**/*.{md,mdx}') && !posix.matchesGlob(file, webChecks));
  const siteUi = paths.some((file) => posix.matchesGlob(file, 'apps/site/**') &&
    !posix.matchesGlob(file, 'apps/site/content/**'));
  const docCommands = changed('scripts/{docs-commands.json,docs-command.mjs}');
  const deploySmoke = changed('scripts/deployment-smoke.mjs');
  const tarballBrowser = changed('scripts/e2e-tarball.mjs');
  const allVisual = fullCi || ui || changed('apps/web/playwright.visual.config.ts');
  const snapshots = paths.filter((file) => posix.matchesGlob(file, 'apps/web/e2e/redesign/snapshots/**/*.png'));
  const visualWorkspace = web || changed('apps/web/e2e/{redesign/workspace.spec.ts,server.ts}') ||
    snapshots.some((file) => posix.basename(file) !== 'landing.png');
  const visualSite = siteUi || changed('apps/web/e2e/redesign/site.spec.ts') ||
    snapshots.some((file) => posix.basename(file) === 'landing.png');

  const qualityPaths = Object.entries(typecheckTargets)
    .filter(([target, dependencies]) => (
      (target === 'apps/web' ? appPaths.length > 0 : changed(`${target}/**`)) ||
      sourceChanged(...dependencies.map((dependency) => `${dependency}/**`))
    ))
    .map(([target]) => target);
  if (paths.some((file) => posix.matchesGlob(file, 'scripts/**/*.{mjs,ts}') && !posix.matchesGlob(file, 'scripts/docs-*')) ||
      changed('release.config.mjs', '.github/workflows/release.yml')) qualityPaths.push('scripts');

  return {
    full_ci: fullCi,
    quality_paths: qualityPaths,
    docs: fullCi || ui || docCommands || changed(
      'apps/site/**', 'scripts/{docs-check.*,cli-smoke.mjs,docker-smoke.sh,systemd-smoke.sh,changed.mjs}',
    ),
    integration: fullCi || backend || changed('packages/{db,server}/**/*.test.ts'),
    e2e: fullCi || web || ui || backend || changed(
      'apps/web/playwright.config.ts', 'apps/web/e2e/*', 'scripts/e2e-provider-stub.mjs',
    ),
    budget: fullCi || web || ui || sourceChanged('packages/core/**', 'scripts/{budget,client-budget}.mjs'),
    visual: allVisual || (visualWorkspace && visualSite) ? 'all' : visualWorkspace ? 'workspace' : visualSite ? 'site' : '',
    pack: files === null || packageConfig || web || sourceChanged('packages/**') ||
      changed('.github/workflows/cli.yml', 'scripts/{cli-smoke.mjs,docs-commands.json}'),
    release_inputs: files === null || packageConfig || hasMatch(releaseSources, ['apps/web/**', 'packages/**']) ||
      changed('.github/workflows/release.yml', 'release.config.mjs', 'scripts/release-candidate.mjs'),
    runtime: fullRelease || changed('scripts/runtime-budget.mjs'),
    tarball: fullRelease || deploySmoke || tarballBrowser || changed('scripts/{e2e-provider-stub,target-smoke}.mjs'),
    docker: fullRelease || deploySmoke || docCommands || tarballBrowser || changed('docker/**', 'scripts/{docker-smoke.sh,e2e-provider-stub.mjs}'),
    systemd: fullRelease || deploySmoke || docCommands || changed('packages/cli/templates/**', 'scripts/systemd-smoke.sh'),
  };
}

export function comparisonBase(eventName, event) {
  if (eventName === 'pull_request') return event.pull_request.base.sha;
  if (eventName === 'push' && !/^0+$/.test(event.before)) return event.before;
}

function getChangedFiles({ GITHUB_EVENT_NAME: eventName, GITHUB_EVENT_PATH: eventPath, GITHUB_SHA: head }) {
  if (eventName === 'workflow_dispatch') return null;
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  try {
    const event = JSON.parse(readFileSync(eventPath, 'utf8'));
    const base = comparisonBase(eventName, event);
    if (!base || !head) throw new Error('Missing comparison revision');
    // A move can affect both the workspace it leaves and the one it enters.
    return git('diff', '--no-renames', '--name-only', '-z', base, head, '--').split('\0').filter(Boolean);
  } catch {
    console.warn('Could not determine changed paths; running the full checks.');
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.includes('--full') ? null : getChangedFiles(process.env);
  const checks = JSON.stringify(checksForChanges(files));
  console.log(checks);
  appendFileSync(process.env.GITHUB_OUTPUT, `checks=${checks}\n`);
}
