# Agent handoff

## Project purpose

This repository is a Playwright and TypeScript automation for Airline Manager 4. It signs in to the game and handles fuel and CO2 purchasing, aircraft maintenance, marketing campaigns, and departures. Selectors rely on the game being set to English.

## Main files

- `tests/airlineManager.spec.ts` is the main end-to-end test and sequences the airline tasks.
- `utils/general.utils.ts` contains login, mouse movement and click helpers, delays, and shared UI interactions.
- `utils/fuel.utils.ts` contains fuel and CO2 purchase thresholds and amount calculations.
- `utils/maintenance.utils.ts` reads aircraft cards, chooses A-checks and repairs, and submits bulk actions.
- `utils/campaign.utils.ts` handles marketing campaign setup.
- `utils/fleet.utils.ts` handles aircraft departures.
- `playwright.config.ts` configures browser projects, timeouts, and video retention.
- `.github/workflows/playwright.yml` is the active GitHub Actions workflow. `.github/workflows/playwright.yml.example` is an archived example, not the active schedule.

## Workflow and environment

The active workflow is scheduled at `17,47 * * * *`, at :17 and :47 UTC. It also supports manual dispatch. `concurrency` serializes runs in the `am4-bot` group and does not cancel an in-progress run. Scheduled and manual runs use the standard GitHub-hosted `ubuntu-24.04` runner. The Playwright test is launched headed under Xvfb with `npx playwright test --headed`. Random delay is enabled for scheduled runs and can add up to 299 seconds before the test starts.

Workflow credentials are GitHub Actions secrets named `EMAIL` and `PASSWORD`. Other thresholds and campaign settings are GitHub Actions variables. The workflow passes them all straight to the test step. Only local runs read them from `.env`. Never put secret values in this file, commits, logs, PR descriptions, or examples. `FORCE_SAVE_VIDEO` controls retaining video for successful tests. Failed tests retain diagnostic media through the configured Playwright settings. Artifacts are retained for seven days.

`playwright.config.ts` sets `trace: 'on-first-retry'`, but Playwright retries are set to zero in both CI and local runs. A failed run therefore does not currently include a trace. Screenshots and videos are retained on failure. Successful-run video saving is enabled only when `FORCE_SAVE_VIDEO` is exactly `true`. The config reads this variable before the test utilities load `.env`, so set it in the shell or workflow environment when requesting a successful-run video.

Scheduled passing runs normally have no files in `test-results/`, since screenshots and videos are kept only on failure unless forced on. The always-run artifact upload step can therefore log a harmless “No files were found” warning on passing scheduled runs.

Typical local commands are `npm install`, `npx playwright install chromium`, then `npx playwright test`. To mimic the workflow's headed mode on Linux, use Xvfb with `xvfb-run --auto-servernum npx playwright test --headed`. The full test signs into and operates a real game account, so do not launch it casually or dispatch the live workflow as a substitute for a mock test. Ask first when the user has not requested a live run.

The test stops at 240 seconds. The slowest run through #495 took about 172, with no reputation campaign purchase. Campaigns run before departures, so a hang there stops planes from leaving.

Variable values are not validated. Prices must be plain digits, because `1,000` is read as 1. `REPAIR_WEAR` must match an option in the game's dropdown, or the run hangs until the time limit.

## Decisions and behavior to preserve

- Keep changes narrow and use separate branches and PRs for distinct fixes. Use conventional commit prefixes such as `fix:`, `feat:`, `ci:`, and `docs:`.
- User prefers concise, plain-English comments that explain workflow intent and help them understand the code later. Translate useful existing Indonesian comments into simple English. Remove a comment only when it adds no understanding.
- The `FORCE_SAVE_VIDEO` spelling is the chosen English variable name. Keep workflow inputs, config, and environment configuration aligned when changing it.
- Keep login details out of uploaded files. When a test fails, Playwright can write the typed password to `error-context.md` in plain text. Keep `PLAYWRIGHT_NO_COPY_PROMPT` set and upload only images and video. The repository is public, and recordings show the login email.
- Existing game UI labels and selectors must continue matching the English interface. Treat these as external UI contracts.
- Playwright's `--headed` workflow mode runs in a virtual display. It is still headed even without a physical monitor. Prior GitHub runs used this workflow command.
- Scheduled jobs may start late or be skipped by GitHub. The workflow also has a random pre-test delay, so compare run start timestamps rather than job completion times when auditing cadence.
- Parts of `README.md` are stale. Its GitHub Actions section says the active workflow is manual-only and recommends an external scheduler, while the current workflow has an active schedule. Check `.github/workflows/playwright.yml` for current workflow behavior.

## Login failure context

Login opens the landing page, clicks `Play Free Now`, waits for the login menu, then enters credentials. The click confirmation and one-reload retry were added after run #37 timed out waiting for the login menu. The click helper uses a randomized point within the button, human-like mouse movement, and mouse down/up. A capture-phase click listener in the page logs `[Login] The Play Free Now button received a click.` and a Playwright console listener forwards that line to the job log. If a timeout occurs during the button attempt while the landing button remains visible and the login menu is absent, the code reloads once and retries. It does not enter credentials until the login menu appears.

In the audit of 70 runs after click logging and reload recovery were introduced, seven runs logged the menu stall. Five recovered after reload. Runs #79 and #87 failed after the reload and both recordings remained on the landing page. They had no click confirmation in the logs. In later cadence data through run #230, all 117 runs after run #113 completed successfully. From run #231 through #495 there were seven more failures: six login menu stalls after the reload and one connection timeout (#392). The sample is small and this history does not establish whether missing click events are caused by a missed click, page readiness, or another browser-side issue. If this recurs, inspect the video and logs first. Consider adding a small pointer-target diagnostic before changing click behavior.

The login flow does not routinely capture general browser console errors, failed network requests, or pointer coordinates. The click line confirms that a click event reached the button, but it does not confirm that the login menu opened. Current diagnostics cannot identify why a click event is absent.

`Logged in successfully!` is logged after the submit click, even if login fails. An account balance above 0 later in the log is better proof.

## Purchase and maintenance notes

CO2 emergency purchases are intentional code behavior. The emergency branch can buy a fixed 1,000,000 quotas when current holding is below 1,000,000, price is below 180, and tank capacity remains. The normal configured CO2 price limit is separate. A purchase log containing `Emergency Buy` should be interpreted using the actual holding, price, and capacity conditions. In manual run #44, the purchase was confirmed in the UI and the `utils/fuel.utils.ts` logic matched the branch under review.

Maintenance selection works from aircraft cards and the configured `HOURS_CHECK` threshold. A card with readable hours is selected when its hours are at or below the threshold. When its hours are unreadable, it is selected only if it also has the game's red warning marker (`.text-danger`). Other unreadable cards are skipped. Bulk actions verify the selected count and button state before submission. Preserve these safeguards when editing selectors or selection logic.

The airline reputation campaign step is off by default. Its screens and selectors were checked in the real game, but it had not bought a campaign live when this was written. No reputation campaign was active during that check, so any second active campaign row counts as one. It buys only if at least `CAMPAIGN_MIN_BALANCE` (default `5000000`) is left afterwards, and a value that is not plain digits blocks the purchase. Supervise the first purchase.

## Prior work and review context

- Earlier merged PRs translated useful comments and identifiers, renamed the video setting to `FORCE_SAVE_VIDEO`, and corrected aircraft A-check hours parsing and selection checks.
- PR #5 (`fix/login-menu-retry`) added the login click confirmation and one-time reload retry. It was merged to `main`.
- PR #6 (`ci/schedule-every-30-minutes`) changed the cron from hourly to twice hourly at :17 and :47 UTC. It was merged to `main`.
- Before PR #6, a recent hourly sample averaged about 60 minutes between starts. The first 116 post-change gaps through run #230 (checked Dec 21, 2026 Toronto time) averaged about 47.8 minutes with a 52.6-minute median. Daily averages varied. The schedule was within the agreed 45–75 minute monitoring range at that check. Recompute from current GitHub history before making new cadence claims.
- A manual run #44 showed that the login and airline operation flow can complete and that the emergency CO2 purchase can occur under its configured conditions.
- PR #8 (`fix/workflow-credential-handling`) stopped failed runs from uploading page text and removed the workflow's `.env` step. It was merged to `main`.
- Passing runs may not save a final screenshot, because the test closes the page without waiting. The user chose to leave this as is.

## Handoff cautions

Conversation notes are historical context, not a substitute for reading current code, workflow, GitHub settings, or run logs. Verify the current default branch and workflow before changes. Do not expose credentials or secret values while investigating configured variables. Do not commit generated reports, recordings, local `.env` files, or mock data unless explicitly requested.
