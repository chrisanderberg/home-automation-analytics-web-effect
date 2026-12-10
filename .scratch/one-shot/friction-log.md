# One-shot friction log

## Implementation

| Attempt | What happened | Consequence | What might help next time |
| --- | --- | --- | --- |
| Run the first Chromium test | The installed Chromium matched Playwright 1.65.2. The initial 1.60.0 pin expected a different revision. The test's first error hook also used a callback absent from Playwright's TestInfo API. | Two setup issues had to be cleared before the test failed at the expected navigation step. | Check the bundled browser revision and type-check the test fixture before the first launch. |
| Build the Compose image | The first container build timed out during `npm ci` even though the host install worked. A retry completed on the same Compose configuration. | The first attempt produced no runnable image. | Check npm registry access from Docker when diagnosing an install timeout. |
| Wire the Foldkit update loop | The installed Foldkit version returns a `{ model, commands }` object and does not export `Update.withModel`. | Type checking caught the mismatch before packaging. | Start from the installed version's type declarations and check the first update loop before expanding the view. |
| Check prototype counter precision in Node | A normal `JSON.parse` rounded the prototype's largest valid counter. SQLite also needs an explicit bigint read mode. | Using ordinary JavaScript numbers anywhere on the ingestion or export path would corrupt valid evidence. | Recover integer tokens from the JSON reviver's source and exercise the signed 64-bit boundary over HTTP. |
| Check persistence across container recreation | The first probe hit a closed socket when Node reused its HTTP connection after Compose recreated the app. | The first probe could not read the CSV after restart. A fresh connection confirmed the totals and idempotency key survived. | Close the HTTP connection before recreation or start a fresh client afterward. |
