# Home Automation Analytics

## Run on a Docker host

From the repository directory, start the app with Docker Compose.

```sh
docker compose up --build --wait
```

Open `http://localhost:8080` on the host or `http://<docker-host-LAN-IP>:8080` from a browser on the LAN. The published port defaults to all host interfaces. Allow TCP 8080 through the host's LAN firewall if needed. Set `HOST_PORT` to change the published port or `BIND_ADDRESS` to bind to one interface. Use `BIND_ADDRESS=127.0.0.1` for host-only access. The app grants configuration access to anyone who can reach the port, so keep it on a trusted network.

SQLite stores configuration under `/data` in the Compose project's `analytics` volume. Keep the same Compose project name when rebuilding or recreating the app. To check persistence, create definitions in the browser, run `docker compose up --force-recreate --wait`, then reopen the same control. `docker compose down` keeps the volume. `docker compose down --volumes` deletes it.

## Configure a lighting experiment

Create an Evening color change control with candidate models such as Sunset and Fixed clock time. Create a separate Late-night dimming control with its own models, for example An hour after sunset. Select a control and add its conditions and evaluation variants.

The identifier is supplied when creating a definition. Use **Edit metadata** to update its label or description. Add a definition with a new identifier when a model changes materially or an evaluation variant measures something different. Identifiers for models, conditions, and evaluation variants are scoped to their control and collection.

## Run the regression tests

Use Node.js 22.22.0 or later, npm, and Docker with the Compose v2 plugin and a running local Docker daemon. From the repository root, install dependencies and run the fast checks.

```sh
npm ci
npm run test:fast
```

The fast command checks the hand-calculated and FastAPI reference results through the HTTP API, along with evidence submission, export, and concurrent reads. It runs without a browser installation.

For the full suite, install Playwright's Chromium and its OS dependencies where required. On Linux, `npx playwright install --with-deps chromium` can install both.

```sh
npx playwright install chromium
npm test
```

The full command runs Docker recovery checks, all HTTP tests, and the Chromium tests, including the lighting walkthrough. Each command starts a fresh Compose project on a Docker-assigned loopback port and removes its containers and SQLite volume when it exits. A failure returns a nonzero status and prints the failing check and recent app logs. Playwright saves browser errors, a screenshot, and a trace under `test-results/` on browser test failures. Open a trace with `npx playwright show-trace <path-to-trace.zip>`.

To run only Playwright against an already running test deployment, use `BASE_URL=http://127.0.0.1:8080 npm run test:e2e` with that deployment's address.

## Read request diagnostics

Each definition API response includes an `X-Trace-Id` header. For example, create a control with an unused identifier, then repeat the request to see a duplicate rejected.

```sh
curl -i -H 'Content-Type: application/json' \
  -d '{"id":"trace-example","name":"Trace example"}' http://localhost:8080/controls
docker compose logs --no-log-prefix app | grep '<value-of-X-Trace-Id>'
```

A successful insert has `http.request`, `sqlite.completed`, `effect.completed`, and `http.response` entries under the same trace ID. The duplicate returns 409 and logs the reason in `effect.failed` and `http.rejected`.

The configuration API exposes `/controls` and `/controls/:control/{models,conditions,variants}`. Use GET to list a collection and POST with JSON to create a definition. Append an identifier to retrieve a definition with GET or update its metadata with PATCH. Send `null` to clear a metadata field.

## Submit observations and export evidence

Register the control, model, condition, and evaluation variant before sending increments. The external control system determines observation eligibility and classifies each holding duration. Submit a separate increment for each eligible model-condition combination, including inactive models allowed by the evaluation variant and any overlapping conditions. Count a transition only when a user changes the control and the change switches acceptability for the same model proposal and eligibility captured immediately before the action.

For example, with the identifiers below registered, submit the time spent in each state in milliseconds and the transition count in each direction.

```sh
curl -i http://localhost:8080/controls/evening-color/observations \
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

Send all four counters as JSON integer tokens between 0 and 9223372036854775807, the same signed 64-bit bound as the FastAPI prototype. At least one must be positive. JavaScript clients sending values above `Number.MAX_SAFE_INTEGER` must serialize the digits directly from an exact value such as a `bigint`. A successful submission returns HTTP 204. Use a fresh key for each new increment and reuse its key on retry. A valid repeat with the same control and key returns HTTP 204 without increasing the totals, even if the retry carries different valid increments. This preserves the FastAPI prototype’s receipt contract. The first valid submission owns the key and defines its contribution. If a total would exceed the counter limit, the request returns HTTP 409 and leaves all totals and the key untouched.

Use `GET /controls/:control/data.csv` to download all observed combinations for one control in model, condition, and variant order. An existing control with no observations returns only the seven-column header.

### Reporting evidence reads

Server-side reporting code can import `readEvidence(db, controlId)` and the `EvidenceRow` type from [`src/server/evidence.ts`](src/server/evidence.ts). The synchronous read returns one row per observed model-condition-variant combination across all variants for the control. Each row uses the CSV field names and all four counters are `bigint`. Keep counters exact when computing ranks. If sending raw counters in JSON, encode them as decimal strings. An existing control with no observations returns an empty array. Missing combinations have no row. An unknown control raises a 404 `RequestError`.

## Review an experiment

In **Reports**, select a control and an evaluation variant, then select **Show report**. The scores table distinguishes stationary acceptability, observed acceptability, and combinations with insufficient or missing evidence. Open **Evidence** to inspect the four counters.

On the configuration page for a control, choose two evaluation variants under **Compare evaluation variants** and select **Compare variants**. Both sides rank the same combinations, limited to those rankable in both variants. Use **Inspect evidence** to see the scores and counters for a row, including combinations excluded from comparison.

To repeat the lighting walkthrough, configure a color control with Sunset and Fixed clock time models and a dimming control with its own model. Submit multiple increments to the color control under each variant. Check that the CSV contains the summed counters for color and only the header for dimming. Inspect the ranking and comparison, recreate the container with the same volume, and repeat those reads.

This experiment supports creating definitions and editing their metadata. The FastAPI prototype also has deletion, identity reservation after deletion, and evidence cleanup workflows. This experiment omits those workflows.
