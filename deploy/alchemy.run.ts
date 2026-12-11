import * as Docker from "@alchemy.run/docker";
import * as Alchemy from "alchemy";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";

export default Alchemy.Stack(
  "lighting-one-shot-02",
  { providers: Docker.providers(), state: Alchemy.localState() },
  Effect.gen(function* () {
    const port = yield* Config.Port("HOST_PORT").pipe(Config.withDefault(18082));
    const image = yield* Docker.Image("app-image", { build: { context: ".." } });
    const data = yield* Docker.Volume("analytics-data");
    const app = yield* Docker.Container("app", {
      image,
      ports: [{ external: port, internal: 8080 }],
      volumes: [{ hostPath: data.name, containerPath: "/data" }],
      start: true,
      restart: "unless-stopped",
    });

    return { container: app.name, volume: data.name, hostPort: port };
  }),
);
