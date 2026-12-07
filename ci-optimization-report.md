# CI optimization report

## Restart checklist

Read this report and `git log -8 --oneline` first after a restart. The starting commit was `e0dc242` on `development`.

- [x] Read repository guidance, all six workflows, and their local build and check entry points. The repository has `README.md` and no `AGENTS.md`, separate CI guide, or local composite actions at the baseline.
- [x] Inventory triggers, jobs, and public job timings.
- [x] Add and commit change detection for pull-request builds and Knip.
- [ ] Exercise the change detector against synthetic commit histories during final validation.
- [x] Apply the remaining trigger, concurrency, timeout, checkout, and cache changes.
- [ ] Run workflow and local validation, document scenarios and savings, and verify the final diff.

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
