# Try the lighting decision

**Home** [http://localhost:18082/](http://localhost:18082/)

When should the lights switch from daytime white to warm white? Start at home and find both reports for **Warm the lights**. For Before and After, scan each condition and identify the leaders, any ties, and where you have insufficient evidence. Inspect one result and explain how its counters and diagnostics affect your choice. Use the comparison to decide whether changing the evaluation variant changes what you would choose. Record which model you would use in each condition and which evidence supports or limits that choice.

## Start a fresh trial

Use Node.js 24.11.1 or later, npm, a browser, and a Docker CLI connected to the target engine. From a fresh checkout of the experiment:

```sh
npm ci --prefix deploy
npm run --prefix deploy deploy -- --stage lighting-trial --yes
```

Use a dedicated stage and a free port. If port 18082 is occupied, set `HOST_PORT` on the deploy command and use that port throughout. For a remote Docker engine, use the Docker host's address in the browser and loader command. Keep this checkout for redeployment and cleanup because it holds the Alchemy state.

## Set up sample evidence

If someone else is preparing the trial, have them finish this section and give you the home URL. To prepare it yourself, use the configuration screen to add these two controls. Set each name so it appears as written in the task.

| Identifier | Name | Description |
| --- | --- | --- |
| trial-warming | Warm the lights | Switch from daytime white to warm white. |
| trial-dimming | Dim the lights | Reduce the light intensity. |

Select **Warm the lights** and add these definitions.

| Type | Identifier | Name | Description |
| --- | --- | --- | --- |
| Model | fixed | Fixed clock | Switch at 7 p.m. local time. |
| Model | sunset | Sunset | Switch at local sunset. |
| Model | sundial | Sundial | Switch at 6 p.m. local solar time. |
| Model | untried | Untried | Switch at civil dusk. |
| Condition | clear | Clear | The sky is clear. |
| Condition | overcast | Overcast | Cloud cover exceeds 75 percent. |
| Condition | rain | Rain | It is raining. |
| Evaluation variant | before | Before | Include eligible proposals regardless of whether they were active. |
| Evaluation variant | after | After | Include only proposals that were active. |

From the checkout root, send the ten sample increments through the HTTP API. The loader uses stable idempotency keys, so the same command can be retried after an interruption.

```sh
node .scratch/one-shot-02/trial/sample.ts http://localhost:18082/
```

Return to home to start the task. After you have recorded your choices, open the [hints and answer key](answer-key.md).

## Recreate the container and clean up

Redeploy the same stage on a second free port to force container replacement while retaining the SQLite volume.

```sh
HOST_PORT=18083 npm run --prefix deploy deploy -- --stage lighting-trial --yes
```

Open the new home URL. Check that both controls, the warming definitions, report results, and CSV totals survive. Use the answer key to check the totals.

When finished, destroy the trial deployment and its sample data from the same checkout.

```sh
npm run --prefix deploy destroy -- --stage lighting-trial --yes
```

## Replay the deployment checks in Chromium

On a fresh deployment, the automated trial creates the same definitions in the browser, submits sample observations twice to check retries, and compares both reports and CSV exports with the answer key. Run it in place of the manual sample setup.

```sh
npm ci
npx playwright install chromium
TEST_BASE_URL=http://localhost:18082 npx playwright test tests/operator-trial.spec.ts
```

After changing the port to recreate the container, run the same assertions against the persisted data without sending any setup requests.

```sh
TEST_BASE_URL=http://localhost:18083 LIGHTING_TRIAL_VERIFY_ONLY=1 npx playwright test tests/operator-trial.spec.ts
```
