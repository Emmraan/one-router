import { describe, expect, it } from 'vitest';
import { checksForChanges, comparisonBase } from './ci-scope.mjs';

describe('CI changed paths', () => {
  it.each([
    [['README.md', 'context/PLAN.md'], []],
    [['apps/site/content/docs/docker.mdx'], ['docs']],
    [['apps/site/app/page.tsx'], ['docs', 'visual']],
    [['apps/web/e2e/redesign/workspace.spec.ts'], ['visual']],
    [['apps/web/e2e/features.spec.ts'], ['e2e']],
    [['apps/web/app/page.tsx'], ['budget', 'e2e', 'pack', 'release_inputs', 'visual']],
    [['packages/server/src/app.ts'], ['e2e', 'integration', 'pack', 'release_inputs']],
    [['packages/server/src/app.test.ts'], ['integration']],
    [['packages/core/src/parser.test.ts'], []],
    [['packages/cli/src/server.ts'], ['pack', 'release_inputs']],
    [['packages/ui/src/index.ts'], ['budget', 'docs', 'e2e', 'pack', 'release_inputs', 'visual']],
    [['docker/compose.yml'], ['docker']],
    [['packages/cli/templates/one-router.service'], ['pack', 'release_inputs', 'systemd']],
    [['scripts/runtime-budget.mjs'], ['runtime']],
    [['scripts/e2e-tarball.mjs'], ['docker', 'tarball']],
    [['scripts/docs-commands.json'], ['docker', 'docs', 'pack', 'systemd']],
    [['apps/site/content/docs/docker.mdx', 'docker/compose.yml'], ['docker', 'docs']],
    [['pnpm-lock.yaml'], ['budget', 'docs', 'e2e', 'full_ci', 'integration', 'pack', 'release_inputs', 'visual']],
    [null, ['budget', 'docker', 'docs', 'e2e', 'full_ci', 'integration', 'pack', 'release_inputs', 'runtime', 'systemd', 'tarball', 'visual']],
  ] as const)('selects the related suites for %j', (files, expected) => {
    const { visual, ...checks } = checksForChanges(files);
    const selected = Object.entries(checks).filter(([, enabled]) => enabled === true).map(([name]) => name);
    if (visual) selected.push('visual');
    expect(selected.sort()).toEqual(expected);
  });

  it('includes downstream workspaces when backend types change', () => {
    expect(checksForChanges(['packages/db/src/schema.ts']).quality_paths).toEqual([
      'apps/web', 'packages/cli', 'packages/db', 'packages/server',
    ]);
    expect(checksForChanges(['packages/cli/src/server.ts']).quality_paths).toEqual(['packages/cli']);
    expect(checksForChanges(['packages/core/src/parser.test.ts']).quality_paths).toEqual(['packages/core']);
    expect(checksForChanges(['apps/web/e2e/app.spec.ts']).quality_paths).toEqual([]);
    expect(checksForChanges(['scripts/docs-commands.json', 'scripts/ci-scope.test.ts']).quality_paths).toEqual(['scripts']);
    expect(checksForChanges(['README.md']).quality_paths).toEqual([]);
  });

  it('splits the landing visual suite from the workspace suite', () => {
    expect(checksForChanges(['apps/site/app/page.tsx']).visual).toBe('site');
    expect(checksForChanges(['apps/web/app/page.tsx']).visual).toBe('workspace');
    expect(checksForChanges(['packages/ui/src/index.ts']).visual).toBe('all');
    expect(checksForChanges(['apps/web/e2e/redesign/snapshots/win32/768/landing.png']).visual).toBe('site');
    expect(checksForChanges(['apps/web/e2e/redesign/snapshots/win32/768/login.png']).visual).toBe('workspace');
  });

  it.each([
    [['packages/cli/README.md'], true, false],
    [['.github/workflows/cli.yml'], true, false],
    [['.github/workflows/release.yml'], false, true],
    [['release.config.mjs'], false, true],
  ] as const)('scopes package checks and release analysis for %j', (files, pack, releaseInputs) => {
    expect(checksForChanges(files)).toMatchObject({ pack, release_inputs: releaseInputs });
  });
});

describe('CI Git comparison', () => {
  const before = '1'.repeat(40);

  it('compares the whole push and requires full checks when main has no previous commit', () => {
    expect(comparisonBase('push', { before })).toBe(before);
    expect(comparisonBase('push', { before: '0'.repeat(40) })).toBeUndefined();
  });

  it('compares the PR merge result against the event base', () => {
    expect(comparisonBase('pull_request', { pull_request: { base: { sha: before } } })).toBe(before);
  });
});
