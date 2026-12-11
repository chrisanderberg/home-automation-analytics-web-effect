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
