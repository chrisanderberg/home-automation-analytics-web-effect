import { Effect, Schema } from "effect";
import { Command, Runtime, type Update } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";
import { Definition } from "../definitions.ts";
import { json } from "./json.ts";
import "./ranking.css";

const Counters = Schema.Struct({
  acceptable_holding_ms: Schema.String,
  unacceptable_holding_ms: Schema.String,
  acceptable_to_unacceptable_transitions: Schema.String,
  unacceptable_to_acceptable_transitions: Schema.String,
});
const ReportRow = Schema.Struct({
  model: Schema.String,
  condition: Schema.String,
  rank: Schema.NullOr(Schema.Number),
  status: Schema.Literals(["ranked", "one_direction_only", "unranked", "absent"]),
  reasons: Schema.Array(Schema.String),
  stationary: Schema.NullOr(Schema.String),
  observed: Schema.NullOr(Schema.String),
  counters: Schema.NullOr(Counters),
});
type ReportRow = typeof ReportRow.Type;

const Catalog = Schema.Struct({
  controls: Schema.Array(Definition),
  variants: Schema.Array(Definition),
  rows: Schema.NullOr(Schema.Array(ReportRow)),
});
const Selection = {
  control: Schema.NullOr(Schema.String),
  variant: Schema.NullOr(Schema.String),
};
const Model = Schema.Struct({
  ...Selection,
  catalog: Schema.NullOr(Catalog),
  error: Schema.NullOr(Schema.String),
});
type Model = typeof Model.Type;

const Loaded = Schema.TaggedStruct("RankingLoaded", { catalog: Catalog });
const Failed = Schema.TaggedStruct("RankingFailed", { error: Schema.String });
const SelectedControl = Schema.TaggedStruct("SelectedRankingControl", { control: Schema.String });
const Navigating = Schema.TaggedStruct("NavigatingToRanking", {});
const Message = Schema.Union([Loaded, Failed, SelectedControl, Navigating]);
type Message = typeof Message.Type;

const definitions = Schema.decodeUnknownSync(Schema.Array(Definition));
const reportRows = Schema.decodeUnknownSync(Schema.Array(ReportRow));

const loadRanking = Command.define("LoadRanking", {
  args: Selection,
  messages: [Loaded, Failed],
  execute: ({ control, variant }) => Effect.tryPromise({
    try: async (signal) => {
      const controls = definitions(await json("/controls", signal));
      const path = `/controls/${encodeURIComponent(control ?? "")}`;
      const variants = controls.some(({ id }) => id === control)
        ? definitions(await json(`${path}/variants`, signal))
        : [];
      const rows = variant && variants.some(({ id }) => id === variant)
        ? reportRows(await json(`${path}/reports/ranking/${encodeURIComponent(variant)}`, signal))
        : null;
      return { _tag: "RankingLoaded" as const, catalog: { controls, variants, rows } };
    },
    catch: (error) => ({ _tag: "RankingFailed" as const, error: error instanceof Error ? error.message : String(error) }),
  }).pipe(Effect.catch(Effect.succeed)),
});

const navigate = Command.define("NavigateToRanking", {
  args: { control: Schema.String },
  messages: [Navigating],
  execute: ({ control }) => Effect.sync(() => {
    window.location.assign(control ? `/reports?control=${encodeURIComponent(control)}` : "/reports");
    return { _tag: "NavigatingToRanking" as const };
  }),
});

function update(model: Model, message: Message): Update.Return<Model, Message> {
  switch (message._tag) {
    case "RankingLoaded": return { model: { ...model, catalog: message.catalog } };
    case "RankingFailed": return { model: { ...model, error: message.error } };
    case "SelectedRankingControl": return { model, commands: [navigate({ control: message.control })] };
    case "NavigatingToRanking": return { model };
  }
}

function option(h: HtmlBuilder<Message>, definition: Definition, selected: string | null) {
  const { id, name } = definition;
  return h.option([h.Value(id), h.Selected(id === selected)], [name ? `${name} (${id})` : id]);
}

function selectionForm(model: Model, catalog: typeof Catalog.Type, h: HtmlBuilder<Message>) {
  const { control, variant } = model;
  const { controls, variants } = catalog;
  const hasControl = controls.some(({ id }) => id === control);
  const hasVariant = variants.some(({ id }) => id === variant);
  return h.div([h.Class("report-selectors")], [
    h.label([], ["Control", h.select([
      h.Disabled(controls.length === 0),
      h.OnChange((value) => ({ _tag: "SelectedRankingControl", control: value })),
    ], [
      h.option([h.Value(""), h.Selected(!hasControl)], ["Select a control"]),
      ...controls.map((definition) => option(h, definition, control)),
    ])]),
    hasControl && control && variants.length
      ? h.form([h.Action("/reports"), h.Method("get")], [
        h.input([h.Type("hidden"), h.Name("control"), h.Value(control)]),
        h.label([], ["Evaluation variant", h.select([h.Name("variant"), h.Required(true)], [
          h.option([h.Value(""), h.Selected(!hasVariant)], ["Select an evaluation variant"]),
          ...variants.map((definition) => option(h, definition, variant)),
        ])]),
        h.button([h.Type("submit"), h.Class("primary")], ["Show report"]),
      ])
      : null,
    !controls.length ? h.p([], ["No controls configured."]) : null,
    control && !hasControl ? h.p([h.Role("alert")], ["Control does not exist."]) : null,
    hasControl && !variants.length ? h.p([], ["No evaluation variants configured for this control."]) : null,
    hasControl && variant && !hasVariant ? h.p([h.Role("alert")], ["Evaluation variant does not exist for this control."]) : null,
  ]);
}

const labels = {
  ranked: "Ranked",
  one_direction_only: "Ranked",
  unranked: "Unrankable",
  absent: "No observations",
};

const asPercent = (value: string | null) => value === null ? "N/A" : `${value}%`;

function table(
  h: HtmlBuilder<Message>,
  name: string,
  rows: readonly ReportRow[],
  columns: readonly string[],
  cells: (row: ReportRow) => readonly string[],
) {
  return h.div([h.Class("report-table"), h.Role("region"), h.AriaLabel(name), h.Tabindex(0)], [
    h.table([h.AriaLabel(name)], [
      h.thead([], [h.tr([], ["Model", "Condition", ...columns].map((column) => h.th([h.Scope("col")], [column])))]),
      h.tbody([], rows.map((row) => h.tr([h.Key(`${row.model}/${row.condition}`)], [
        h.th([h.Scope("row")], [row.model]),
        h.td([], [row.condition]),
        ...cells(row).map((value) => h.td([], [value])),
      ]))),
    ]),
  ]);
}

function view(model: Model, h: HtmlBuilder<Message>) {
  const { catalog, error, control } = model;
  const rows = catalog?.rows;
  const observed = rows?.filter(({ counters }) => counters !== null) ?? [];
  return {
    title: "Variant ranking | Home Automation Analytics",
    body: h.div([], [
      h.header([], [h.div([h.Class("frame report-header")], [
        "Home Automation Analytics",
        h.a([h.Href(control ? `/?control=${encodeURIComponent(control)}` : "/")], ["Configuration"]),
      ])]),
      h.main([h.Class("frame")], [
        h.h1([], ["Variant ranking"]),
        catalog ? selectionForm(model, catalog, h) : h.p([h.Role(error ? "alert" : "status")], [error ?? "Loading report…"]),
        rows && observed.length === 0 ? h.p([], ["No observations for this evaluation variant."]) : null,
        rows?.length ? table(h, "Scores", rows, [
          "Rank", "Stationary acceptability", "Observed acceptability", "Diagnostics",
        ], (row) => [
          row.rank === null ? "N/A" : String(row.rank),
          asPercent(row.stationary), asPercent(row.observed),
          row.reasons.length ? `${labels[row.status]}: ${row.reasons.join("; ")}` : labels[row.status],
        ]) : null,
        observed.length ? h.details([h.Class("report-evidence")], [
          h.summary([], ["Evidence"]),
          table(h, "Evidence", observed, [
            "Acceptable holding duration (ms)", "Unacceptable holding duration (ms)",
            "User-initiated transitions (acceptable to unacceptable)",
            "User-initiated transitions (unacceptable to acceptable)",
          ], ({ counters }) => counters ? [
            counters.acceptable_holding_ms, counters.unacceptable_holding_ms,
            counters.acceptable_to_unacceptable_transitions, counters.unacceptable_to_acceptable_transitions,
          ] : []),
        ]) : null,
      ]),
    ]),
  };
}

export function runRanking() {
  const query = new URLSearchParams(window.location.search);
  const control = query.get("control");
  const variant = query.get("variant");
  Runtime.run(Runtime.makeApplication({
    Model,
    container: document.getElementById("app"),
    init: (): Update.Return<Model, Message> => ({
      model: { control, variant, catalog: null, error: null },
      commands: [loadRanking({ control, variant })],
    }),
    update,
    view,
  }));
}
