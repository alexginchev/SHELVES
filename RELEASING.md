# Releasing SHELVES

Every production release gets a unique version and name. Routine deployments increment the patch (`0.2.1` → `0.2.2`); substantial features increment the minor (`0.2.2` → `0.3.0`); major milestones increment the major (`0.3.0` → `1.0.0`). Lower components reset after a larger bump. A retry of a failed deployment of the same commit is the same release; a rollback restores its historical version.

The only public app domain is `https://shelves.world`. Preserve that exact `PUBLIC_ORIGIN` and run live checks on it. Do not substitute the provider-generated Render hostname. Verify a same-origin authentication request from the browser reaches login validation rather than returning the origin-protection error; never disable CSRF protection to make a misconfigured domain work.

1. Prepare once before publishing: `npm run release:prepare -- patch "Release name" "What changed for readers"`. Substitute `minor` or `major` when appropriate. The command updates package.json, package-lock.json and releases.json together. Versioning is explicit before deployment, never an uncommitted mutation during Render builds.
2. Run `npm run release:check -- --deploy`, the relevant tests, and `npm run build`. The deploy check refuses versions equal to or older than the live app. If the live app cannot be checked, investigate before deploying.
3. Publish the exact changes to main. The App checks workflow validates release metadata, tests and builds the app, then creates a GitHub release and `vX.Y.Z` tag named `vX.Y.Z — Release name` using GitHub’s built-in token. No extra API key is needed. Existing releases are preserved on CI retries; ordinary commits without a version change do not create another release.
4. Wait for the workflow to succeed and verify the tag targets the intended release commit. Trigger the existing Render service with the connected Render tools. Auto-deploy is currently disabled; this workflow does not change it or provision services.
5. Wait for the deployment to become live. Verify the SHA, `/api/health`, `/api/ready`, the About version/name and relevant changed behavior.

About renders local reader-facing history from releases.json. The site has no GitHub links. GitHub release names and notes come from the same history, while About and the health endpoint read the package version. CI checks their consistency. Only successful code checks can publish a GitHub release; a published release records a tested build, while Render’s deployment status remains the source of truth for whether it is live.
