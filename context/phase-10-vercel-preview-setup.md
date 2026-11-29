# Phase 10 Vercel preview setup and verification

Use this guide to create a dedicated test deployment from `phase-10-hardening` and configure hosted verification for Phase 10.

**Keep GitHub's default branch as `main`.** Create the Vercel project with the CLI, then let GitHub Actions deploy the checked-out phase revision. This avoids the import screen's initial branch selection. No merge or production deployment is needed.

Verified against the repository configuration and official documentation on November 29, 2026. The project-creation command was also checked with `vercel@68.0.0 project create --help`.

## 1. Prepare the test resources

You need:

- A checkout of `Emmraan/one-router` on `phase-10-hardening`, Node.js 24, and pnpm 10.33.2.
- Permission to create a Vercel project and its environment variables.
- Permission to manage GitHub Actions environment secrets in this repository.
- A dedicated Turso database with a read/write database token.
- A private S3-compatible bucket with credentials for reading, writing, and deleting test objects.
- Two different strong passwords and a stable 32-byte encryption key, stored privately.

Use disposable resources without production data. The smoke test creates and deletes data and exercises archive import. Keep the database, bucket, encryption key, and passwords consistent across preview deployments.

Run all terminal commands below from the repository root, where `pnpm-workspace.yaml` exists. Use PowerShell unless a block says Bash. Stop on an error before running the next command.

Check your checkout before starting:

```powershell
git status --short
git branch --show-current
node --version
pnpm --version
```

The branch must be `phase-10-hardening`. Preserve any existing local work before switching branches. Do not reset or discard it.

## 2. Create the Vercel project without importing `main`

Skip project creation if you already created a dedicated Phase 10 test project. Reuse that project's name in the link command instead.

Sign in:

```powershell
pnpm dlx vercel@68.0.0 login
```

In the Vercel dashboard, select the team that should own the project. Copy its team slug into the variable below. Replace `YOUR_VERCEL_TEAM_SLUG` before running the commands. The example project name can be changed if already taken.

```powershell
$VercelScope = 'YOUR_VERCEL_TEAM_SLUG'
pnpm dlx vercel@68.0.0 project create one-router-phase10-preview --scope $VercelScope
pnpm dlx vercel@68.0.0 link --project one-router-phase10-preview --scope $VercelScope
```

Select the existing dedicated project if prompted. `project create` creates the project; `link` associates this local checkout with it. Neither command is the preview deployment.

Expected result: the project appears in Vercel, and `.vercel/project.json` exists at the repository root. This repository already ignores `.vercel/`; do not commit its contents.

Keep this test project disconnected from Git integration so that GitHub Actions controls deployments. If you already imported the repository into this dedicated project, disconnect it under the project's **Settings > Git**. Do not change another project's connection. You do not need to change either the GitHub default branch or Vercel's Production Branch setting.

### Configure its build settings

Open the dedicated Vercel project's **Settings > Build and Deployment** and save:

| Setting | Value |
| --- | --- |
| Root Directory | `apps/web` |
| Include files outside the root directory in the Build Step | Enabled |
| Node.js version | `24.x` |
| Framework preset | Other; the checked-in configuration uses `@vercel/static-build` |
| Install command | Automatic pnpm detection; leave the override disabled |
| Build command | Leave the override disabled; the builder runs the package's `vercel-build` script |
| Output directory | Leave the override disabled; preserve the checked-in adapter's Build Output API output |

The configuration is in [`apps/web/vercel.json`](../apps/web/vercel.json). The package's `vercel-build` script builds the static UI and the Hono function adapter. Do not substitute a plain Next.js deployment or use `apps/site` as this project's root.

CLI and CI commands still run from the repository root. `apps/web` is the saved Vercel Root Directory setting, not a reason to run commands from `apps/web` or repeat that path with `--cwd`.

### If a GitHub subfolder URL still builds the repository root

The URL `https://github.com/Emmraan/one-router/tree/phase-10-hardening/apps/web` identifies a source location. Confirm the saved project build root separately; do not rely on the URL alone to configure it.

1. Open the Vercel project that owns the failed deployment. The reported failure was associated with the `one-router` project; changing a different test project's settings will not affect it.
2. Open **Settings > Build and Deployment > Root Directory**, select **Edit**, enter only `apps/web`, and save. Do not enter a GitHub URL, a leading slash, the branch name, or `apps/web/package.json`.
3. Enable access to files outside that directory. In **Framework Settings**, select **Other** and save; keep the existing build adapter and disabled command/output overrides from the table above.
4. Verify that the deployment's source revision is from `phase-10-hardening`. A directory setting does not choose a Git branch.
5. Create a fresh Preview build after saving. With GitHub Actions, re-run the appropriate job so `vercel pull` fetches the new settings before `vercel build`. With a Git-triggered deployment, redeploy the correct phase revision with the existing build cache disabled.
6. If CI still targets a different project, compare `VERCEL_PROJECT_ID` and `VERCEL_ORG_ID` with the project whose settings you edited. The CLI's local project link does not replace GitHub's configured IDs.

The repository-root `package.json` intentionally has no `next` dependency. `apps/web/package.json` already declares it. Do not add Next.js to the workspace root to conceal this mismatch.

`[NEXT_NO_VERSION]` is emitted by Vercel's Next.js builder. This application uses the custom static-build adapter, so a Next.js-builder failure calls for checking the saved root, framework, source revision, and selected project first. If it persists, retain the sanitized build-log section showing the selected builder and build command; the error alone cannot identify which saved setting was ignored.

## 3. Create the database and bucket

### Turso

1. Create a new database for Phase 10 preview testing in Turso.
2. Choose a location near your Vercel function region where possible.
3. Copy the database's `libsql://...` URL.
4. Create a database token with read/write access to that database.
5. Save the URL and token privately for the next section.

The application initializes its database on startup. Use an empty database for the first CI bootstrap. Do not point the preview at production or change the encryption key while reusing its data.

### Private S3-compatible storage

1. Create a private bucket dedicated to this test.
2. Create S3 API credentials scoped to that bucket, with object read, write, and delete permissions.
3. Copy the S3 API endpoint, signing region, bucket name, access key ID, and secret access key.

Uploads pass through ONE ROUTER's server. Keep public bucket access disabled; a public download domain and browser-to-bucket CORS are unnecessary for this flow.

For Cloudflare R2, use these values with your own account and bucket:

| Variable | R2 value |
| --- | --- |
| `S3_ENDPOINT` | `https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com` |
| `S3_REGION` | `auto` |
| `S3_BUCKET` | Your private bucket name |
| `S3_FORCE_PATH_STYLE` | `true` |

Use R2's S3 access key ID and secret access key, rather than an unrelated Cloudflare API bearer token. For AWS S3 or another compatible service, use its documented endpoint, region, credentials, and addressing mode. The endpoint should not already include the bucket name when using path-style addressing.

S3 configuration is required for this verification because the shared smoke test uploads, downloads, and deletes an attachment. An application deployment with uploads disabled cannot pass that test.

## 4. Set the Vercel Preview variables

Open the dedicated project's **Settings > Environment Variables**. Add the following to **Preview**, applying to all preview branches. Do not select only `phase-10-hardening`: the current workflow pulls the common Preview scope without `--git-branch`.

| Vercel variable | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | The dedicated database URL |
| `TURSO_AUTH_TOKEN` | Its read/write token |
| `ONE_ROUTER_ENCRYPTION_KEY` | One stable, random 32-byte key encoded as 64 hexadecimal characters |
| `INITIAL_PASSWORD` | The initial bootstrap password, called password A below |
| `S3_ENDPOINT` | The service's S3 API endpoint |
| `S3_REGION` | Its signing region, such as `auto` for R2 |
| `S3_BUCKET` | The private test bucket name |
| `S3_ACCESS_KEY_ID` | The bucket's S3 access key ID |
| `S3_SECRET_ACCESS_KEY` | The matching secret access key |
| `S3_FORCE_PATH_STYLE` | `true` for the R2 configuration above; otherwise follow the service's requirements |

Optionally set `ONE_ROUTER_MAX_FILE_MB=4`. The Vercel adapter caps this value at 4 MiB. Use small text, PDF, and image fixtures; request overhead also counts toward the hosting platform's request limit.

Generate the encryption key privately on your own computer:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Store its output in Vercel and a protected backup. Do not paste it into chat, commit it, or include it in screenshots or shared logs. Do not regenerate it on each deployment.

Choose password A and a different password B in your password manager. Use at least 20 characters with varied characters for both. Password B must also pass the application's password policy; avoid common passwords and long repeated strings.

Do not set `ONE_ROUTER_AUTH_TOKEN`, `ONE_ROUTER_TRUST_PROXY`, or additional allowed origins merely to make the smoke test pass. The standard preview test uses same-origin cookie sessions. Live provider keys are configured through the application's provider settings later.

The variable-name reference is [`.env.vercel.example`](../.env.vercel.example). Configure secrets through the dashboards; do not commit a filled environment file. Saved variable changes require a new deployment, which the CI job creates.

## 5. Add the GitHub Actions secrets

### Find the project IDs and create a deployment token

Read only the link metadata created in section 2:

```powershell
$VercelLink = Get-Content .vercel/project.json -Raw | ConvertFrom-Json
$VercelLink | Select-Object orgId, projectId
```

Use the values from this exact test project. `VERCEL_ORG_ID` is the `orgId`, not the team slug.

Create an access token on Vercel's **Account Settings > Tokens** page. Give it permission to pull settings, build, and deploy this project. Limit its scope to the project where available, or its owning team. Store it privately as the GitHub `VERCEL_TOKEN` secret below.

### Configure the `deployment-preview` environment

In the GitHub repository, open **Settings > Environments**. Create or open the environment named exactly `deployment-preview`, then add these **Environment secrets**:

| GitHub secret | Value |
| --- | --- |
| `VERCEL_ORG_ID` | `orgId` from the dedicated project's link metadata |
| `VERCEL_PROJECT_ID` | `projectId` from the same metadata |
| `VERCEL_TOKEN` | The deployment access token |
| `VERCEL_INITIAL_PASSWORD` | Password A, exactly matching Vercel's `INITIAL_PASSWORD` |
| `VERCEL_SMOKE_OWNER_PASSWORD` | Password B, different from password A |

If `deployment-preview` already exists, reuse it. The `vercel-preview` job explicitly selects that environment. Secrets saved under another environment, such as `deployment-preview-ci`, or entered as environment variables instead of secrets, are not read by the job. Add the values under **Environment secrets** in `deployment-preview` before re-running it.

If this environment restricts deployment branches, allow `phase-10-hardening`. A protected-branches-only policy must actually include that branch, or use a selected-branch rule. If required reviewers are configured, approve the deployment in the workflow run when it waits for approval. Availability of these settings depends on the repository and plan.

Vercel's project variables and GitHub's environment secrets are separate stores. Turso and S3 credentials belong in Vercel; the current workflow pulls them during the build. They are not additional GitHub secrets required by this job.

### Handle Vercel Deployment Protection

If the preview is protected, open Vercel **Project Settings > Deployment Protection > Protection Bypass for Automation** and create a bypass secret. Add its exact value to the GitHub `deployment-preview` environment as:

```text
VERCEL_AUTOMATION_BYPASS_SECRET
```

The smoke script sends this value in `x-vercel-protection-bypass`. Use a secret from the same project that `VERCEL_PROJECT_ID` points to. Without it, Vercel may deny the request or return its own sign-in page with HTTP 200, even at `/health`. A successful health check returns ONE ROUTER JSON with `database: ok`. This bypass does not replace the application's owner password.

Open protected previews through your authorized Vercel account. Do not append a secret to a preview URL you share in chat.

## 6. Run the hosted verification

**Let CI perform the first login and password change.** Do not complete the application's first-login wizard yourself before the first smoke run.

1. Open **GitHub > Actions > Release verification**.
2. Open the latest run for `phase-10-hardening` containing the Vercel preview job.
3. Select **Re-run failed jobs** after all settings and secrets are saved.
4. Approve the `deployment-preview` deployment if GitHub requests an environment review.
5. Wait for the `vercel-preview` job to complete.
6. In Vercel's **Deployments** list, open the new **Preview** deployment from that run and copy its generated HTTPS URL.

The workflow also declares `workflow_dispatch`, but GitHub may not show its **Run workflow** button while the workflow is absent from the default branch. Re-run an existing phase-branch run in that case. Do not merge into `main` or change the default branch just to expose the button.

A re-run uses the original run's revision. Use the newest appropriate phase-branch run, and record its commit SHA. When code changes later, verification must run again for that revision; an older green run is not release evidence for newer code.

### What CI runs

The existing job checks out the run's revision and uses these commands from the repository root. The variables below come from GitHub secrets; you do not need to run this Bash block locally.

```bash
pnpm dlx vercel@68.0.0 pull --yes --environment=preview --token "$VERCEL_TOKEN"
pnpm dlx vercel@68.0.0 build --token "$VERCEL_TOKEN"
address=$(pnpm dlx vercel@68.0.0 deploy --prebuilt --yes --token "$VERCEL_TOKEN")
node scripts/deployment-smoke.mjs preview "$address"
```

There is no `--prod`: this creates a Preview deployment. The job maps GitHub's `VERCEL_INITIAL_PASSWORD` to the smoke process's `INITIAL_PASSWORD` and `VERCEL_SMOKE_OWNER_PASSWORD` to `OWNER_PASSWORD`.

On an empty database, the smoke test changes password A to password B. On later runs, it first tries password B and reuses the initialized owner. Keep password B synchronized with GitHub if it is ever changed. Replacing `INITIAL_PASSWORD` does not reset an existing owner's password.

The general deployment docs recommend removing `INITIAL_PASSWORD` after setup. For this dedicated CI test, retain password A and its matching GitHub secret until bootstrap/recovery verification is finished. It is not the current owner's login password after the change to B. Before any production use, follow the normal deployment hardening and password lifecycle.

## 7. Know which checks are covered

| Check | Current coverage |
| --- | --- |
| HTTPS preview and Turso connectivity | Hosted smoke checks `/health` and waits for `database: ok` |
| Login and bootstrap password change | Exercised on the first run; later runs log in as the existing owner |
| Security headers and cookie flags | Checks include CSP, no script `unsafe-inline`, `nosniff`, HSTS, `Secure`, `HttpOnly`, and `SameSite=Lax` |
| Auth and CSRF gates | Checks unauthenticated `/v1/models`; first bootstrap also checks forced-password access and a cross-origin mutation |
| Chat/message storage | Creates a fixture chat and message, then reads them back |
| S3 attachments | Uploads a small text file, compares downloaded bytes, and deletes it |
| Encrypted archives | Exports, validates a preview, and merge-imports a `.onerouter` archive |
| Cleanup | Deletes the test attachment and fixture chat on the successful path; inspect disposable resources after interrupted failures |
| Hosted browser suite | Still pending; the current Vercel job is HTTP smoke only |
| Real provider calls and stream delivery | Owner checks below; smoke does not make a live AI request |
| Vercel cold start at most 2 seconds | Still pending; neither smoke readiness polling nor local bootstrap timing proves this |
| Turso/S3 disaster recovery, upgrade, uninstall | Separate owner checks below |

The existing five Playwright tests passed against fixture, packed CLI, and Docker targets. They still contain localhost origins, fixed fixture passwords, fixture-provider assumptions, and local database/test-statistics access. Pointing `E2E_BASE_URL` at this preview alone will not produce valid hosted coverage.

Hosted browser automation needs those assumptions adapted, protection handled, and a controlled HTTPS provider fixture reachable from Vercel. Do not expose a test-statistics endpoint or weaken provider URL validation to run it. This setup guide does not implement or claim that coverage.

## 8. Complete the remaining owner checks

Perform these on disposable instances. Record the date, revision, target, provider/model where applicable, result, and a non-secret evidence location in [`context/RELEASE.md`](RELEASE.md).

### Providers and HTTPS streaming

1. After CI succeeds, sign in to the preview with password B.
2. In provider settings, configure OpenAI, Anthropic, and Gemini using your own test accounts. Discover models and select an available model for each.
3. For each provider, send a short chat, reload and verify persistence, stop a longer stream, and try one invalid credential. Confirm public errors do not reveal credentials.
4. Exercise the configured model through the authenticated gateway using the [gateway guide](../apps/site/content/docs/gateway.mdx). Record provider/model and pass/fail, never credentials or cookies.
5. Use the browser's Network panel on a real HTTPS preview: confirm response text arrives progressively, stopping cancels the response, and SSE includes `Cache-Control: no-store, no-transform`.
6. Confirm secure cookies, HSTS, and same-origin rejection on the hosted target. Vercel evidence does not prove a separate VPS reverse proxy works.

Test Ollama on the local or Docker installation where it is reachable. `localhost` on Vercel is not your computer. The current Ollama exception supports local use; do not bypass SSRF checks to connect a hosted preview to a private address.

### Archive and infrastructure recovery

1. Create a test chat, attachment, and provider configuration. Export a password-protected `.onerouter` archive.
2. On a separate empty disposable instance, try an incorrect passphrase and confirm nothing is imported. Import with the correct passphrase and compare the chat, attachment bytes, and masked provider configuration.
3. Separately verify infrastructure recovery: pause writes, capture the Turso database and bucket objects consistently, and retain the matching encryption key separately.
4. Restore into a second database and bucket, then connect an isolated deployment using the original encryption key and a token for the restored database. Confirm owner login, chats, attachment bytes, and masked provider configuration.
5. Preserve evidence before deleting the disposable restored resources. An archive merge into the same database is not this infrastructure recovery test.

For a whole-data-directory local/Docker restore, stop the service first and copy the entire data directory, including its matching encryption key and attachments. See [backup and restore](../apps/site/content/docs/backup.mdx).

### Cold start, upgrade, and uninstall

- Measure a request to the hosted Hono function, such as `/health`, on an instance confirmed cold using platform invocation evidence. Record the deployment, region, request timing, initialization timing when exposed, and measurement boundary. Compare the agreed cold-start metric against the 2-second budget. Keep network round-trip timing separate from server initialization; an idle wait, warm request, static page request, or green smoke run alone is insufficient.
- Follow the target's upgrade procedure with existing chat and attachment data, then verify both survive. Until a published N-1 exists, label prior-implementation-commit evidence accurately.
- Follow the documented uninstall procedures for each target. Confirm the non-purge path preserves data. Purge only explicitly selected disposable resources. Include the separately managed Turso database and bucket in the hosted cleanup decision.
- Keep previously declined real VPS/TLS verification marked unverified unless it is actually performed. Keep final release approval separate from a successful preview deployment.

## 9. Troubleshoot setup failures

| Symptom | Check and smallest correction |
| --- | --- |
| Import screen only offers `main` | Use CLI project creation in section 2; Git integration is unnecessary for this pipeline |
| `[NEXT_NO_VERSION]` or a GitHub subfolder URL still builds the workspace root | Follow section 2's subfolder troubleshooting: explicitly save Root Directory `apps/web` and Framework Preset `Other` on the project that actually failed, then start a fresh build of the phase revision |
| Project name already exists | Link the intended existing test project, or choose a different unused name |
| Project not found or CLI returns 403 | Check the selected team, project IDs, token scope, and token expiry |
| Job fails at `Require preview credentials` | Open the existing `deployment-preview` environment and confirm all five names are listed under **Environment secrets**. Values under `deployment-preview-ci` or **Environment variables** do not count. |
| Job waits before any build | Check environment approval requirements and whether the phase branch is allowed |
| Missing `apps/web`, missing workspace dependency, or wrong build | Use repo-root CLI commands, Root Directory `apps/web`, outside-root files enabled, and the checked-in builder without conflicting overrides |
| App reports missing Turso/key configuration | Save the required Vercel variables in common Preview scope, then run a fresh build/deployment |
| `/health` returns a Vercel login page or protection error | Configure the automation bypass secret; distinguish Vercel protection from ONE ROUTER authentication |
| Deployment is Ready, then `No healthy database response` | The smoke suite stopped while waiting for `/health`, before attachment tests. Use the health check below to distinguish protection, routing, and database startup failures. |
| `/api/auth/login` returns 401 after `/health` passes | Check which password the connected Turso database actually accepts. For an owner who already changed their password, set `VERCEL_SMOKE_OWNER_PASSWORD` to the current password. For an owner still awaiting the first password change, put the actual bootstrap password in `VERCEL_INITIAL_PASSWORD` and keep password B distinct. |
| Login returns 429 | Stop concurrent logins or smoke runs, respect `Retry-After`, and wait for lockout expiry before retrying |
| `POST /api/files` returns `503 STORAGE_UNAVAILABLE` | The S3 adapter is disabled. Check that the bucket name and both credentials are set in the common Preview scope. |
| `POST /api/files` returns `500` after the smoke suite logs in | Authentication and the chat write/read checks have passed. Follow the attachment troubleshooting below before rerunning. |
| Existing data cannot be decrypted | Restore the original encryption key for that database; redeploy without generating a replacement key |
| HTTP smoke passes but browser E2E fails | The current fixture suite is not yet adapted to hosted origins, credentials, providers, and statistics |
| Preview passed but the release has not started | Check the ready marker and the required jobs for the exact `main` revision. Phase 10's deferred checks are recorded in the [release checklist](RELEASE.md). |

When a deployment is Ready but the smoke test cannot reach a healthy response, open `/health` on the exact Preview URL printed by that CI run while signed in to Vercel:

- **`200` and `"database":"ok"`:** the application can reach Turso. Verify that GitHub `deployment-preview` has the active automation bypass secret from the deployed Vercel project. Use the function logs from the failed run to check for a startup issue that has since cleared.
- **Vercel sign-in or protection error:** the request has not reached ONE ROUTER. Verify Vercel access for the browser or the project's automation bypass secret for CI.
- **`503` from ONE ROUTER:** inspect that deployment's function logs and check common Preview scope for `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ONE_ROUTER_ENCRYPTION_KEY`, and `INITIAL_PASSWORD` for a new database. Check that the token belongs to that database and permits writes and migrations. Keep the original encryption key for an existing database.
- **`404` or HTML from the application:** check that the deployment contains the Hono function and that `/health` routes to it.

Changing Vercel's `INITIAL_PASSWORD` does not replace a password already stored in Turso. If the current password is unknown, use [password recovery for Vercel](../apps/site/content/docs/passwords.mdx#reset-on-vercel) with the dedicated Preview database and its existing encryption key. Set `VERCEL_INITIAL_PASSWORD` to the temporary recovery password and `VERCEL_SMOKE_OWNER_PASSWORD` to the distinct password CI should set. If repeated failures may have locked the account, pause login attempts and reruns for 15 minutes after the last attempt before trying again. The login route returns the same `401` for an invalid password and a locked account.

### Attachment upload returns 500

The cloud attachment route writes the encrypted object through S3 and then records its metadata in Turso. The smoke test expects `201` for its small `smoke.txt` upload. A generic `500` does not identify whether the object write or metadata write failed.

1. Check **Vercel > Project > Settings > Environment Variables** for the S3 settings in section 4. Confirm that they apply to common Preview and point to the same bucket and account.
2. For Cloudflare R2, use the S3 API endpoint shown for the bucket, including its jurisdiction if applicable. Use `S3_REGION=auto`, `S3_FORCE_PATH_STYLE=true`, and the matching **Access Key ID** and **Secret Access Key** from an R2 credential with **Object Read & Write** permission for that bucket. Use the S3 endpoint without the bucket path.
3. Open the project's **Logs** for the exact failing deployment and filter for `POST /api/files`, status `500`, around the CI failure time. Keep the request ID, error code, and `storageStatus` when present. `S3_UPLOAD_REQUEST_FAILED` means the request never returned an S3 HTTP response; `S3_UPLOAD_REJECTED` includes the bucket service's HTTP status; `ATTACHMENT_METADATA_WRITE_FAILED` means the object write succeeded before its metadata insert failed. Older deployments may show only the generic status.
4. After correcting any Preview variables, rerun the failed job to create a new preview with those values. The attachment and archive checks must still pass before hosted verification is complete.

If the storage service returns `403 InvalidAccessKeyId`, verify that the endpoint belongs to the bucket's account and that the Access Key ID is active there. Replace the Access Key ID and Secret Access Key together if the pair is stale or was created for another account. Update both the common Vercel Preview variables and any local preview configuration used for verification.

If a run is interrupted, keep using the dedicated test database and bucket while investigating. Do not delete data to hide a failure. Review logs without sharing secrets, request headers, archive passphrases, or downloaded environment files.

## 10. Share the result and retain the release gate

After setup, share only:

- The generated HTTPS preview URL, without a secret query string.
- The GitHub Actions run URL and its commit SHA.
- Whether `vercel-preview` passed, and any sanitized failing step/error.
- Whether Deployment Protection is enabled and whether the GitHub bypass secret is configured.
- The owner checks completed and those still pending.

Do not send password A/B, provider keys, Turso/S3 credentials, the encryption key, session cookies, or the automation bypass secret in chat.

The release workflow uses the owner approval in [`context/RELEASE.md`](RELEASE.md) and requires every automated check on the exact `main` revision. A passing phase-branch preview is evidence for that revision only.

## References

Repository sources:

- [Release verification workflow](../.github/workflows/release-verification.yml)
- [Shared deployment smoke script](../scripts/deployment-smoke.mjs)
- [Vercel build configuration](../apps/web/vercel.json) and [build script](../apps/web/scripts/build-vercel.mts)
- [Server environment handling](../packages/server/src/env.ts) and [password policy](../packages/server/src/auth/password.ts)
- [Vercel deployment guide](../apps/site/content/docs/vercel.mdx), [configuration](../apps/site/content/docs/configuration.mdx), and [release evidence](RELEASE.md)

Official service documentation:

- [Vercel project creation](https://vercel.com/docs/cli/project)
- [Vercel project linking](https://vercel.com/docs/cli/link)
- [Vercel external CI/CD pipelines](https://vercel.com/docs/git/external-pipelines)
- [Vercel build settings](https://vercel.com/docs/builds/configure-a-build)
- [Vercel framework override](https://vercel.com/docs/project-configuration/vercel-json#framework)
- [Vercel environment variables](https://vercel.com/docs/environment-variables)
- [Vercel automation protection bypass](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)
- [Vercel access tokens](https://vercel.com/docs/accounts/access-tokens)
- [GitHub deployment environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
- [Turso quickstart](https://docs.turso.tech/quickstart)
- [Cloudflare R2 S3 API](https://developers.cloudflare.com/r2/api/s3/api/)
