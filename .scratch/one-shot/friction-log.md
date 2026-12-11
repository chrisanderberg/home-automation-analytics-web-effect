# One-shot friction log

## Implementation

| Attempt | What happened | Consequence | What might help next time |
| --- | --- | --- | --- |
| Run the first Chromium test | The installed Chromium matched Playwright 1.65.2. The initial 1.60.0 pin expected a different revision. The test's first error hook also used a callback absent from Playwright's TestInfo API. | Two setup issues had to be cleared before the test failed at the expected navigation step. | Check the bundled browser revision and type-check the test fixture before the first launch. |
| Build the Compose image | The first container build timed out during `npm ci` even though the host install worked. A retry completed on the same Compose configuration. | The first attempt produced no runnable image. | Check npm registry access from Docker when diagnosing an install timeout. |
| Wire the Foldkit update loop | The installed Foldkit version returns a `{ model, commands }` object and does not export `Update.withModel`. | Type checking caught the mismatch before packaging. | Start from the installed version's type declarations and check the first update loop before expanding the view. |
| Check prototype counter precision in Node | A normal `JSON.parse` rounded the prototype's largest valid counter. SQLite also needs an explicit bigint read mode. | Using ordinary JavaScript numbers anywhere on the ingestion or export path would corrupt valid evidence. | Recover integer tokens from the JSON reviver's source and exercise the signed 64-bit boundary over HTTP. |
| Check persistence across container recreation | The first probe hit a closed socket when Node reused its HTTP connection after Compose recreated the app. | The first probe could not read the CSV after restart. A fresh connection confirmed the totals and idempotency key survived. | Close the HTTP connection before recreation or start a fresh client afterward. |
| Build both reports in parallel | Both agents reached a usage limit before committing. Their worktrees retained the partial changes and both had touched the application entry points. | Integration required recovering the edits, resolving entry-point conflicts, and consolidating duplicated math before running the full suite. | Keep recoverable commits as each test passes. Agree on the shared calculation and navigation interfaces before splitting related reports. |
| Run integrated Chromium tests | Chromium reported that the identifier pattern was invalid under HTML's Unicode Sets rules. A configuration navigation check also timed out on the initial combined run. | Browser validation was ineffective, and the run exposed a navigation check that needed re-verification. | Test actual form validation in Chromium and rerun the full suite against the combined build. |

## Operator walkthrough

| Attempt | What happened | Consequence | What might help next time |
| --- | --- | --- | --- |
| Compare two variants, then open a ranking for the same control | Comparison lives on the configuration page and ranking opens on a separate Reports page. The control carries across, and the operator selects the ranking variant. | The walkthrough required switching pages and choosing a variant again before inspecting its score. | Try placing both reports in the same workspace and carrying the variant selection across. |
| Reopen the lighting experiment after recreating the container | Chromium found the saved controls and reports. The color control's CSV was byte-for-byte identical and the untouched dimming control still exported only the header. | The selected Compose volume preserved the measurements and their definitions. Verification ran from the Docker host over loopback. | Repeat from a separate homelab LAN device during the operator's walkthrough. |

## Operator trial — browser reports

The operator expected a model-by-condition rank grid and the prototype's green-to-red relative rank colors. The scores table answered individual lookups but lost the visual comparison across conditions. Starting from a control, the operator found the Before/After comparison but missed the header link named Reports, which opens the single-variant view. The two report tickets specified numerical correctness independently. The browser walkthrough used known controls and links and exercised only one condition. For the next attempt, evaluate both reports from the home page using one control with several models and conditions. Ask the operator to find both reports and interpret the grid without a direct URL.
