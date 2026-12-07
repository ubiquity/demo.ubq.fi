# CI optimization report

## Restart checklist

Read this report and `git log -8 --oneline` first after a restart. The starting commit was `e0dc242` on `development`.

- [x] Read repository guidance, all six workflows, and their local build and check entry points. The repository has `README.md` and no `AGENTS.md`, separate CI guide, or local composite actions at the baseline.
- [x] Inventory triggers, jobs, and public job timings.
- [x] Add and commit change detection for pull-request builds and Knip.
- [x] Exercise the change detector against synthetic commit histories.
- [x] Apply the remaining trigger, concurrency, timeout, checkout, and cache changes.
- [x] Run workflow and local validation, document scenarios and savings, and verify the final diff.

## Baseline inventory

| Workflow | Triggers | Job and runner | Verification or output | Runner time per job |
| --- | --- | --- | --- | --- |
| Build | Every push and pull request, manual dispatch | `build`, `ubuntu-22.04` | Install Deno dependencies, generate the TypeScript configuration, bundle the web app with esbuild, upload the `static` artifact | 8–14 seconds, median 11, 9 jobs |
| Cloudflare Deploy | Push to `development`, manual dispatch | `deploy`, `ubuntu-latest` | Install Bun and Deno dependencies, then build and deploy the web app with Wrangler when deployment credentials are available | 16 and 25 seconds, 2 jobs. One stopped before the build and the other failed at Wrangler, so a successful deploy could take longer |
| Conventional Commits | Every push | `Conventional Commits`, `ubuntu-latest` | The upstream action checks the latest commit message in the event against its Conventional Commits rules | 22–27 seconds, median 25, 7 jobs |
| Spell Check | Every push | `Check for spelling errors`, `ubuntu-latest` | Install Bun dependencies and run the repository-wide `format:cspell` command | 11–18 seconds, median 14, 7 jobs |
| Knip-reporter | Completion of `Knip` | `knip-reporter`, `ubuntu-latest` | For a non-successful Knip run, consume its JSON artifact and publish the report and annotations | Both sampled jobs were skipped. An active job is estimated at 15–30 seconds from its checkout, install, and API calls |
| Knip | Every pull request | `run-knip`, `ubuntu-latest` | Install Bun dependencies, analyze the full web project for unused code and dependencies, and attempt to upload diagnostics on failure | 13 and 16 seconds, 2 jobs |

Timings come from each job's `started_at` and `completed_at` in the jobs API for the latest 30 public runs. Runs without runner work are excluded from the ranges. [Public Actions run sample](https://api.github.com/repos/ubiquity/demo.ubq.fi/actions/runs?per_page=30)

## When the jobs run

Build and Knip each report a `changes` job on every pull request, including drafts. They compare the event's base and head commits from their merge base. The check covers deleted paths and both sides of a rename. If the comparison fails, the full jobs are eligible to run. The unchanged check names `build` and `run-knip` report as skipped when their change detector finds only unrelated paths.

The web jobs can skip root readme and report changes, Markdown under `docs/`, the GitHub pull request template and ownership metadata, the standalone Foundry contracts and their configuration, and the test-repository selection utility. Any other path triggers both jobs. This includes all workflows, CI scripts, dependency manifests, lockfiles, toolchain files, and shared configuration. There is no application or contract test suite configured in the baseline workflows. Build and Knip still run their complete commands whenever selected.

The Build push trigger covers `development` and tags, with the full build and artifact upload on those refs and on manual runs. Removing feature-branch push builds avoids the duplicate build on a pull request update. Spell Check and Conventional Commits keep their all-push triggers. Each push can change the input to those checks, and neither workflow has a duplicate pull-request run. The commit-message check uses the same upstream rule and latest-pushed-commit selection without cloning the action repository or installing its dependencies. [Upstream Conventional Commits implementation](https://github.com/ubiquity/action-conventional-commits/tree/b35d0804a7c274a295a55ae4c388429d1f1a7fce/src)

Cloudflare Deploy uses the same unrelated paths as push exclusions on `development`. Manual deploys stay available for every ref. Deployment uses a common concurrency group and lets an active deployment finish. GitHub can replace an older pending deploy with the latest pending run in that group. The build, Wrangler version, deployment command, secret references, and artifact contents retain their existing configuration. [GitHub Actions concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)

Knip keeps its existing `knip` command and JSON fallback. The upstream job's exit status follows that command sequence, including the fallback's exit status. The reporter runs after failures and timeouts, and consumes the same artifact and report inputs. Its JSON mode can prepare comments and annotations without setting up Bun or installing the repository. The workflow declares the permissions used for reading artifacts and publishing those diagnostics.

| Job or behavior | Docs only, `README.md` | Web source, `static/scripts/demo/demo.ts` | Workflow file, `.github/workflows/build.yml` |
| --- | --- | --- | --- |
| `Build changes`, `Knip changes` on the PR | Run | Run | Run |
| `build` on the PR | Skipped check | Full build and artifact | Full build and artifact |
| `run-knip` on the PR | Skipped check | Full Knip scan | Full Knip scan |
| `knip-reporter` after the PR's Knip workflow | Skipped when change detection succeeds | Runs on Knip workflow failure or timeout | Runs on Knip workflow failure or timeout |
| `Check for spelling errors`, `Conventional Commits` on a same-repository push | Run | Run | Run |
| `build` on push to `development` | Full build and artifact | Full build and artifact | Full build and artifact |
| `deploy` on push to `development` | Workflow omitted | Runs with existing credential guard | Runs with existing credential guard |

Branch CI and PR CI cancel superseded runs in their own concurrency groups. All jobs use standard Linux runners. The change jobs fetch history, and the remaining checkouts are shallow. Checkout credentials are discarded. Bun and Deno cache downloaded dependencies using lockfile-based keys, and the install and verification steps still execute. Job timeouts range from 3 minutes for the change detectors up to 15 minutes for deployment, with headroom for cold downloads and API calls. The repository has no schedules, matrices, or release workflows.

## Validation

- `actionlint -color=false -verbose .github/workflows/*.yml` with official release `v1.7.12` returned exit status 0 and reported `Found 0 errors in 6 files`. PyYAML independently parsed all six workflows and confirmed unique keys, unchanged existing check names, and preserved PR triggers. [Official actionlint release](https://github.com/rhysd/actionlint/releases/tag/v1.7.12)
- `shellcheck .github/scripts/web-changes.sh` passed. Ten synthetic Git cases passed, covering the three examples, a diverging base, contract-only changes, lockfile and toolchain changes, an empty diff, a rename out of web source, deleted source, a filename containing a newline, and an unavailable revision.
- `node --check .github/scripts/check-commit-message.cjs` passed. The check matched 12 upstream fixtures, 15 additional rule cases, and 4 push-payload cases covering the newest message and empty or missing commit lists.
- `deno install` and `deno task build` passed on Deno 2.9.8 with local placeholder build values. The deploy workflow's Bun-then-Deno install order and build also passed. `bunx wrangler@4.20.3 deploy --dry-run` completed and produced a local bundle.
- `bun install`, `bun run knip`, `bun run knip-ci`, and `CSPELL_WORDS=SUPABASE bun run format:cspell` passed on Bun 1.4.0. CSpell found 0 issues in 21 files. The pinned reporter's bundled JSON path accepted the generated report in a checkout without Bun or project dependencies.
- `git diff --check` passed. The diff is limited to workflow YAML, two CI scripts under `.github/scripts/`, and this report. Local and static validation covered the workflow changes. Hosted check delivery, cache hits, and live publishing remain unverified in this checkout.

## Estimated savings and owner actions

- **Typical pull request update with web code:** about **0.35 runner minutes** saved for one same-repository push followed by a pull request update. Start with 11 seconds saved by dropping the duplicate Build and about 20 seconds saved by the commit-message check. Subtract about 10 seconds for the two change jobs, estimated at 5 seconds each from observed runner and checkout overhead. A docs-only update saves about **0.8 runner minutes** by also skipping the 11-second PR Build and the 14–16-second Knip job. Cache hits, cancellations, and skipped deploys are excluded from these estimates.
- **A month at the observed volume:** about **1.7 runner minutes** saved. November 2026 had two source PR updates, two matching branch pushes, and two additional Sentinel candidate pushes. The four removed push builds save about 44 seconds and the four lighter commit checks save about 80 seconds, with about 20 seconds of change detection added. The sample had zero Cloudflare Deploy runs. [November Actions runs](https://api.github.com/repos/ubiquity/demo.ubq.fi/actions/runs?created=2026-11-01..2026-11-30&per_page=100)
- **Per-job rounding:** If counting each sub-minute job as a whole minute, a source PR update with one push uses one more rounded minute and a docs-only update uses one fewer. The November sample comes out even because the four added change jobs replace four push builds at that granularity. Standard hosted runners are free for this public repository. [GitHub Actions runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing)
- **Owner actions:** None required. Workflow names, existing job check names, and deployment secret references are preserved. Sentinel needs no bot-specific setting.
