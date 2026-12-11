# Home Automation Analytics

## Deploy on Docker

Use Node.js 24.11.1 or later, npm, and a Docker CLI connected to the target engine. From a fresh checkout:

```sh
npm ci --prefix deploy
npm run --prefix deploy deploy -- --stage trial --yes
```

Open http://localhost:18082/ on the Docker host or use the Docker host's address from another machine. An empty deployment opens Experiment configuration with an Add control button.

Use **Add control** separately for warming and dimming. Select a control to add its models, conditions, and evaluation variants. Describe what each strategy does and how each variant evaluates it. Use a new identifier when changing the meaning of a definition. Editing metadata keeps the identifier and its evidence associations.

Alchemy stores deployment state under `deploy/.alchemy` in this checkout. Keep it for subsequent deploys and cleanup. The app stores its SQLite database in a named Docker volume. To exercise container replacement, redeploy the same stage with a second unused port, then visit the new URL and reopen both controls:

```sh
HOST_PORT=18083 npm run --prefix deploy deploy -- --stage trial --yes
```

You can redeploy again without `HOST_PORT` to return to port 18082. Give additional deployments different stages and free host ports. To remove the trial deployment **and its data**, run:

```sh
npm run --prefix deploy destroy -- --stage trial --yes
```

## Run checks

```sh
npm ci
npm ci --prefix deploy
npx playwright install chromium
npm run check
npm test
```

After installing dependencies, set `TEST_BASE_URL` to an empty Docker deployment to run the same Chromium test there. The test creates warming and dimming definitions.

## Submit observations and export evidence

Register the control, model, condition, and evaluation variant before sending increments. The external control system determines observation eligibility and classifies each holding duration. Submit a separate increment for each eligible model-condition combination, including inactive models allowed by the evaluation variant and any overlapping conditions. Count a transition only when a user changes the control and the change switches acceptability for the same model proposal and eligibility captured immediately before the action.

For example, with the identifiers below registered, submit the time spent in each state in milliseconds and the transition count in each direction.

```sh
curl -i http://localhost:18082/controls/evening-color/observations \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: color-observation-0001' \
  -d '{
    "model": "sunset",
    "condition": "occupied",
    "variant": "all-models",
    "acceptable_holding_ms": 900000,
    "unacceptable_holding_ms": 100000,
    "acceptable_to_unacceptable_transitions": 9,
    "unacceptable_to_acceptable_transitions": 1
  }'
```

Send all four counters as JSON integer tokens between 0 and 9223372036854775807, the same signed 64-bit bound as the FastAPI prototype. At least one must be positive. JavaScript clients sending values above `Number.MAX_SAFE_INTEGER` must serialize the digits directly from an exact value such as a `bigint`. A successful submission returns HTTP 204. The `Idempotency-Key` header is optional. Without it, every successful submission adds its increments, even if the request body repeats. To retry safely, send a fresh nonblank key for each new increment and reuse that key on retry. A repeat with the same control, key, and increments returns HTTP 204 without increasing the totals. Reusing a key with a different observation returns HTTP 409. If a total would exceed the counter limit, the request returns HTTP 409 and leaves all totals and the key untouched.

Use `GET /controls/:control/data.csv` to download all observed combinations for one control in model, condition, and variant order. An existing control with no observations returns only the seven-column header.

### Reporting evidence reads

Server-side reporting code can import `readEvidence(db, controlId)` and the `EvidenceRow` type from [`src/server/evidence.ts`](src/server/evidence.ts). The synchronous read returns one row per observed model-condition-variant combination across all variants for the control. Each row uses the CSV field names and all four counters are `bigint`. Keep counters exact when computing ranks. If sending raw counters in JSON, encode them as decimal strings. An existing control with no observations returns an empty array. Missing combinations have no row. An unknown control raises a 404 `RequestError`.

## Try the lighting decision

Use the [lighting operator trial](.scratch/one-shot-02/trial/README.md) to compare strategies on sample evidence.
