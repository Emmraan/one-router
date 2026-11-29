import { describe, expect, it } from 'vitest';
import { releaseBlockers, requiredReleaseChecks } from './release-readiness.mjs';

const green = (): Array<{ name: string; status: string; conclusion: string | null }> =>
  requiredReleaseChecks.map((name) => ({ name, status: 'completed', conclusion: 'success' }));

describe('release evidence gate', () => {
  it('accepts a revision with every required check successful', () => {
    expect(releaseBlockers(green())).toEqual([]);
  });

  it('rejects a revision with a missing required check', () => {
    expect(releaseBlockers(green().slice(1))).toEqual([requiredReleaseChecks[0]]);
  });

  it.each(['skipped', 'failure', 'cancelled', 'neutral', null])('does not count %s as success', (conclusion) => {
    const checks = green();
    checks[0] = { ...checks[0], conclusion };
    expect(releaseBlockers(checks)).toContain(requiredReleaseChecks[0]);
  });

  it('rejects an in-progress check even if a conclusion is present', () => {
    const checks = green();
    checks[0].status = 'in_progress';
    expect(releaseBlockers(checks)).toContain(requiredReleaseChecks[0]);
  });
});
