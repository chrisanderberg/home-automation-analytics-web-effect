# One-shot friction log

## Implementation

| Attempt | What happened | Consequence | What might help next time |
| --- | --- | --- | --- |
| Run the first Chromium test | The installed Chromium matched Playwright 1.65.2. The initial 1.60.0 pin expected a different revision. The test's first error hook also used a callback absent from Playwright's TestInfo API. | Two setup issues had to be cleared before the test failed at the expected navigation step. | Check the bundled browser revision and type-check the test fixture before the first launch. |
| Build the Compose image | The first container build timed out during `npm ci` even though the host install worked. A retry completed on the same Compose configuration. | The first attempt produced no runnable image. | Check npm registry access from Docker when diagnosing an install timeout. |
| Wire the Foldkit update loop | The installed Foldkit version returns a `{ model, commands }` object and does not export `Update.withModel`. | Type checking caught the mismatch before packaging. | Start from the installed version's type declarations and check the first update loop before expanding the view. |
