import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { registerConfiguration } from "./configuration.ts";
import { openDatabase } from "./database.ts";
import { registerObservations } from "./observations.ts";
import { registerRankingReport } from "./reports.ts";
import { registerComparison } from "./comparison.ts";

const db = openDatabase(process.env.DATABASE_PATH ?? "data/analytics.sqlite");
const app = new Hono();
app.use("/controls/*", bodyLimit({ maxSize: 64 * 1024 }));
registerConfiguration(app, db);
registerObservations(app, db);
registerComparison(app, db);
registerRankingReport(app, db);
const serveBrowser = serveStatic({ path: "./dist/index.html" });
app.get("/", serveBrowser);
app.get("/reports", serveBrowser);
app.get("/assets/*", serveStatic({ root: "./dist" }));

const port = Number(process.env.PORT ?? 8080);
const server = serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, ({ port }) => {
  console.log(`Home Automation Analytics listening on port ${port}`);
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => db.close()));
}
