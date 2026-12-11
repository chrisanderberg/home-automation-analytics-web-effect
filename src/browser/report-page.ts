import { Effect, Schema } from "effect";
import { Command, Runtime } from "foldkit";
import type { Html, HtmlBuilder } from "foldkit/html";
import { Definition } from "../definitions.ts";
import { failureMessage, listControls } from "./http.ts";
import { appHeader, controlNavigation, reportNavigation, reportTitle, type ReportMode } from "./navigation.ts";

const Controls = Schema.Array(Definition);
const Model = Schema.Struct({
  controls: Schema.NullOr(Controls),
  error: Schema.NullOr(Schema.String),
});
const Loaded = Schema.TaggedStruct("Loaded", { controls: Controls });
const Failed = Schema.TaggedStruct("Failed", { error: Schema.String });
type Message = typeof Loaded.Type | typeof Failed.Type;

const loadControls = Command.define("LoadControls", {
  args: {},
  messages: [Loaded, Failed],
  execute: () => Effect.tryPromise({
    try: async (signal) => ({ _tag: "Loaded" as const, controls: await listControls(signal) }),
    catch: (error) => ({ _tag: "Failed" as const, error: failureMessage(error) }),
  }).pipe(Effect.catch(Effect.succeed)),
});

export function reportPage<Message>(
  h: HtmlBuilder<Message>,
  mode: ReportMode,
  { controls, error }: typeof Model.Type,
  controlId: string | null,
  report: (control: Definition) => Html,
) {
  const title = reportTitle(mode);
  const selected = controls?.find(({ id }) => id === controlId);
  return {
    title: `${title} | Home Automation Analytics`,
    body: h.div([], [
      appHeader(h),
      h.main([h.Class("frame")], [
        h.h1([], [title]),
        controls ? h.div([h.Class("workspace")], [
          h.aside([], [controlNavigation(h, controls, controlId, mode)]),
          h.div([h.Class("details")], [
            selected ? h.section([h.Class("control")], [
              h.h2([], [selected.name || selected.id]),
              reportNavigation(h, selected.id, mode),
              report(selected),
            ]) : h.p([], [controlId ? "Control does not exist. Select a listed control." : "Select a control to view its reports."]),
          ]),
        ]) : h.p([h.Role(error ? "alert" : "status")], [error ?? "Loading controls…"]),
      ]),
    ]),
  };
}

export function runReport(controlId: string | null, mode: ReportMode, emptyMessage: string) {
  Runtime.run(Runtime.makeApplication({
    Model,
    container: document.getElementById("app"),
    init: () => ({ model: { controls: null, error: null }, commands: [loadControls({})] }),
    update: (model, message: Message) => ({
      model: message._tag === "Loaded" ? { ...model, controls: message.controls } : { ...model, error: message.error },
    }),
    view: (model, h) => reportPage(h, mode, model, controlId, () => h.p([], [emptyMessage])),
  }));
}
