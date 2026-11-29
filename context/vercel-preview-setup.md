# Vercel preview verification

[Release verification](../.github/workflows/release-verification.yml) deploys the workspace to Vercel Preview and runs HTTP smoke tests against Turso and S3-compatible storage. Use a dedicated Vercel project, database, and private bucket so the checks can create and delete fixtures without touching production data.

## Permanent GitHub Actions environments

| Environment | Job | Configuration |
| --- | --- | --- |
| `deployment-preview` | `vercel-preview` in Release verification | Vercel project IDs, deployment token, smoke passwords, and automation bypass secret if needed |
| `release` | `release` in [Release](../.github/workflows/release.yml) | `NPM_TOKEN` only when npm publication is enabled; GitHub publication uses the workflow's `GITHUB_TOKEN` |

The `Preview` and `Production` entries created by Vercel's Git integration are separate from these Actions environments. Vercel project variables for this smoke test go in Vercel's common **Preview** scope.

## 1. Create or link the test project

Reuse the existing test project if it is already configured. Run the CLI from the repository root with Node.js 24 and pnpm. Replace the example team and project names with yours:

```powershell
pnpm dlx vercel@68.0.0 login
$VercelScope = 'YOUR_VERCEL_TEAM_SLUG'
pnpm dlx vercel@68.0.0 project create one-router-ci-preview --scope $VercelScope
pnpm dlx vercel@68.0.0 link --project one-router-ci-preview --scope $VercelScope
```

Omit `project create` when linking an existing project. CLI-created projects can be deployed from Actions without a Git integration or changes to the GitHub default branch.

In the project's **Settings > Build and Deployment**, set the **Root Directory** to `apps/web`, enable **Include files outside the root directory in the Build Step**, select Node.js **24.x** and the **Other** framework preset, and leave install, build, and output overrides disabled. [`apps/web/vercel.json`](../apps/web/vercel.json) selects the static-build adapter, which runs the package's `vercel-build` script to package the static UI and Hono function. Keep running CLI commands from the repository root.

To get project IDs for GitHub, read the link metadata (the `.vercel/` directory is gitignored):

```powershell
$VercelLink = Get-Content .vercel/project.json -Raw | ConvertFrom-Json
$VercelLink | Select-Object orgId, projectId
```

## 2. Configure Vercel Preview variables

Create a dedicated Turso database with a read/write token and a private S3-compatible bucket with object read, write, and delete permissions. Server-side uploads do not need a public bucket or browser CORS. In **Settings > Environment Variables**, set the following for **Preview** without a branch override: the workflow's `vercel pull` does not select a Git branch.

| Vercel variable | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | Dedicated `libsql://` database URL |
| `TURSO_AUTH_TOKEN` | Its read/write token |
| `ONE_ROUTER_ENCRYPTION_KEY` | Stable random 32-byte key, encoded in hex or base64. Keep a protected backup. |
| `INITIAL_PASSWORD` | Strong bootstrap password for an empty database (password A) |
| `S3_ENDPOINT` | S3 API endpoint; for R2 use the account endpoint, including its jurisdiction if applicable |
| `S3_REGION` | Signing region, `auto` for R2 |
| `S3_BUCKET` | Private test bucket name |
| `S3_ACCESS_KEY_ID` | S3 access key ID for that bucket |
| `S3_SECRET_ACCESS_KEY` | Matching secret access key |
| `S3_FORCE_PATH_STYLE` | `true` for R2; otherwise follow the storage service's requirements |

For path-style addressing, use the endpoint without the bucket path. S3 is required for CI's attachment round-trip. See [`.env.vercel.example`](../.env.vercel.example) for the variable template and the [Vercel deployment docs](../apps/site/content/docs/vercel.mdx) for regular app deployments.

## 3. Configure GitHub environment secrets

Go to **Settings > Environments > `deployment-preview`** in GitHub. Put these values under **Environment secrets**:

| Secret | Value |
| --- | --- |
| `VERCEL_ORG_ID` | Vercel link metadata's `orgId`, not the team slug |
| `VERCEL_PROJECT_ID` | `projectId` from the same project |
| `VERCEL_TOKEN` | Vercel access token with access to the project or its owning team |
| `VERCEL_INITIAL_PASSWORD` | Password A, exactly matching `INITIAL_PASSWORD` in Vercel |
| `VERCEL_SMOKE_OWNER_PASSWORD` | A different strong owner password (password B), or the current owner password if already initialized |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Required if Vercel Deployment Protection is enabled. Generate in that project's **Deployment Protection > Protection Bypass for Automation**. |

Allow `main` if the GitHub environment restricts deployments. Let CI perform the first login on an empty database: it signs in with A and changes the password to B. Subsequent runs reuse B. If someone changes the preview owner's password, update `VERCEL_SMOKE_OWNER_PASSWORD` to match. Changing `INITIAL_PASSWORD` alone does not reset an existing owner.

## 4. Run and verify

Open **Actions > Release verification**. The workflow runs on pushes to `main`; you can also dispatch it for `main`. For a setup failure, **Re-run failed jobs** redeploys the original run's commit with refreshed project settings. Approve the environment deployment if GitHub requests review.

The `vercel-preview` job pulls the common Preview settings, builds the checked-out revision, and deploys with `--prebuilt` to Preview. The job log contains the generated URL. The [smoke script](../scripts/deployment-smoke.mjs) checks HTTPS, Turso health, owner login, security headers, chat persistence, S3 attachment upload/download/delete, and encrypted archive preview and merge import. First bootstrap also checks the required password change and cross-origin mutation rejection. Hosted browser coverage, cold-start timing, and live provider checks are separate from this HTTP suite. See the [release checklist](RELEASE.md) for the recorded verification and deferred checks.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `[NEXT_NO_VERSION]` or workspace packages missing | Confirm the saved `apps/web` root, outside-root access, and Other preset on the project identified by `VERCEL_PROJECT_ID`. The root manifest intentionally has no Next.js dependency. |
| `Require preview credentials` fails | Confirm the five required values are **secrets** in exactly `deployment-preview`. |
| `No healthy database response` | Open `/health` on the exact deployment. If protected, verify the active automation bypass secret for that project. If ONE ROUTER returns `503`, inspect function logs and verify the common Preview Turso and encryption settings. Healthy JSON contains `"database":"ok"`. |
| Login returns `401` | Confirm the owner's actual password in Turso. If locked, stop retries and wait 15 minutes after the last attempt. For an unknown password, follow [Vercel password recovery](../apps/site/content/docs/passwords.mdx#reset-on-vercel) with the preview database and its original encryption key. |
| Upload returns `503 STORAGE_UNAVAILABLE` | Set the bucket and both S3 credentials in the common Preview scope. |
| Upload returns `500` | Filter Vercel function logs for the failing `POST /api/files`. `S3_UPLOAD_REQUEST_FAILED` means no response from storage, `S3_UPLOAD_REJECTED` includes `storageStatus`, and `ATTACHMENT_METADATA_WRITE_FAILED` means the S3 write succeeded but the Turso metadata write failed. For `403 InvalidAccessKeyId`, confirm the endpoint account and replace stale access key ID and secret as a pair. |
| Release waits after preview passes | Check the readiness marker and required check results for the exact `main` SHA in the [release checklist](RELEASE.md). |

After changing Preview settings, rerun the job to create a fresh deployment. For diagnosis, share the run URL, commit SHA, and sanitized error or request ID; keep keys, passwords, bypass secrets, session cookies, and archive passphrases private.
