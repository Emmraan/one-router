import { appendFileSync } from 'node:fs';
import semanticRelease from 'semantic-release';
import { commitAnalyzer, createReleaseConfig } from '../release.config.mjs';

const { branches, tagFormat } = createReleaseConfig(false);
// Use Git's local checkout so the dry run can check tags and push access without credentials.
const result = await semanticRelease({
  branches,
  tagFormat,
  plugins: [commitAnalyzer],
  repositoryUrl: '.',
  dryRun: true,
  ci: false,
});

appendFileSync(process.env.GITHUB_OUTPUT, `publish=${Boolean(result?.nextRelease)}\n`);
