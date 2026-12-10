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

## Run the Chromium tests

With the Compose service running, install the Node dependencies and the Playwright browser.

```sh
npm ci
npx playwright install chromium
npm run check
npm run test:e2e
```

Set `BASE_URL` if testing a different host or port. Use a test deployment because the tests create uniquely named definitions. On failure, Playwright reports the named step and saves browser errors, a screenshot, and a trace under `test-results/`. Open a trace with `npx playwright show-trace <path-to-trace.zip>`.

## Read request diagnostics

Each definition API response includes an `X-Trace-Id` header. For example, create a control with an unused identifier, then repeat the request to see a duplicate rejected.

```sh
curl -i -H 'Content-Type: application/json' \
  -d '{"id":"trace-example","name":"Trace example"}' http://localhost:8080/controls
docker compose logs --no-log-prefix app | grep '<value-of-X-Trace-Id>'
```

A successful insert has `http.request`, `sqlite.completed`, `effect.completed`, and `http.response` entries under the same trace ID. The duplicate returns 409 and logs the reason in `effect.failed` and `http.rejected`.

The configuration API exposes `/controls` and `/controls/:control/{models,conditions,variants}`. Use GET to list a collection and POST with JSON to create a definition. Append an identifier to retrieve a definition with GET or update its metadata with PATCH. Send `null` to clear a metadata field.
