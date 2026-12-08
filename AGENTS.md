# SHELVES deployment rules

The owner requires a new version for every production deployment, a larger bump for major updates, named versions on GitHub, and no GitHub links in the reader-facing site.

The only public domain is **https://shelves.world**. `PUBLIC_ORIGIN` must be exactly `https://shelves.world`. Use this domain for account email links and all live browser/API checks. The provider-generated Render address is infrastructure metadata, never a replacement public origin. Do not add it as an allowed origin or change this setting based on `get_service.url`.

- Before each deploy, run `npm run release:prepare -- patch "Release name" "Reader-facing change"`. Use `minor` for substantial feature releases and `major` for major milestones. Never reuse a version for a new deploy; failed-deploy retries of the same prepared release do not need another bump. Rollbacks preserve the historical release identity.
- Run `npm run release:check -- --deploy` before triggering Render. This verifies package/lockfile/history agreement and requires a version greater than the live app.
- Commit the package, lockfile and `releases.json` together with the implementation. Preserve historical notes. Do not bump on server startup or during builds.
- Wait for App checks and its named GitHub release job to succeed, then deploy that exact commit to the existing Render service. Confirm the deployed SHA, health/readiness and About version after it becomes live.
- Keep release notes inside About; do not add repository, commit, tag or GitHub release links to the site.

See `RELEASING.md` for commands and exceptions.
