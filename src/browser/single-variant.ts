import { Schema } from "effect";
import { Runtime } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";
import type { EvidenceRow } from "../evidence.ts";
import { assessEvidence, formatPercent, rankScores } from "../report-ranking.ts";
import { definitionLabels } from "./definition-labels.ts";
import { Definitions } from "./http.ts";
import { loadControls, loadSelectedReport, ReportData, ReportLoadMessage } from "./report-data.ts";
import { reportPage } from "./report-page.ts";
import "./single-variant.css";

const Model = Schema.Struct({
  controls: Schema.NullOr(Definitions),
  error: Schema.NullOr(Schema.String),
  report: Schema.NullOr(ReportData),
  reportError: Schema.NullOr(Schema.String),
  variant: Schema.NullOr(Schema.String),
  selected: Schema.NullOr(Schema.String),
});
type Model = typeof Model.Type;

const SelectVariant = Schema.TaggedStruct("SelectVariant", { variant: Schema.String });
const InspectEvidence = Schema.TaggedStruct("InspectEvidence", { key: Schema.String });
const Message = Schema.Union([ReportLoadMessage, SelectVariant, InspectEvidence]);
type Message = typeof Message.Type;

const pairKey = (model: string, condition: string) => `${model}/${condition}`;
const background = (position: number) => {
  const stops = [[159, 214, 167], [250, 222, 126], [238, 154, 155]];
  const segment = Math.min(Math.floor(position * 2), 1);
  const fraction = position * 2 - segment;
  const channels = stops[segment].map((start, i) => Math.round(start + fraction * (stops[segment + 1][i] - start)));
  return `rgb(${channels.join(", ")})`;
};

function evidenceDetails(
  h: HtmlBuilder<Message>,
  row: EvidenceRow,
  assessment: ReturnType<typeof assessEvidence>,
  model: string,
  condition: string,
) {
  const metrics = [
    ["Observed acceptability", formatPercent(assessment.observed)],
    ["Stationary acceptability", formatPercent(assessment.stationary)],
    ["Acceptable holding duration", `${row.acceptable_holding_ms} ms`],
    ["Unacceptable holding duration", `${row.unacceptable_holding_ms} ms`],
    ["Transitions into unacceptable", String(row.acceptable_to_unacceptable_transitions)],
    ["Transitions into acceptable", String(row.unacceptable_to_acceptable_transitions)],
  ];
  return h.section([h.Class("rank-evidence"), h.AriaLabel("Selected evidence")], [
    h.h3([], [`${model} / ${condition}`]),
    h.dl([], metrics.map(([label, value]) => h.div([], [h.dt([], [label]), h.dd([], [value])]))),
    h.h4([], ["Diagnostics"]),
    assessment.diagnostics.length
      ? h.ul([], assessment.diagnostics.map((diagnostic) => h.li([], [diagnostic])))
      : h.p([], ["No diagnostics"]),
  ]);
}

function rankGrid(h: HtmlBuilder<Message>, report: typeof ReportData.Type, variant: string, selected: string | null) {
  const { models, conditions } = report;
  if (!models.length && !conditions.length) {
    return h.p([], ["Configure at least one model and one condition to view the grid."]);
  }

  const modelLabels = definitionLabels(models);
  const conditionLabels = definitionLabels(conditions);
  const results = new Map(report.evidence.filter((row) => row.variant === variant).map((row) => [
    pairKey(row.model, row.condition), { row, assessment: assessEvidence(row) },
  ]));
  const ranks = rankScores([...results].flatMap(([key, { assessment }]) =>
    assessment.stationary ? [{ key, score: assessment.stationary }] : [],
  ));
  const result = selected === null ? undefined : results.get(selected);
  const selectedModel = result && modelLabels.get(result.row.model);
  const selectedCondition = result && conditionLabels.get(result.row.condition);

  return h.div([], [
    !models.length || !conditions.length
      ? h.p([], ["Configure at least one model and one condition to rank combinations."])
      : null,
    h.div([h.Class("rank-legend")], [
      h.div([h.Class("rank-scale")], [
        h.span([], ["Best rank"]),
        h.span([h.Class("rank-gradient"), h.AriaHidden(true)], []),
        h.span([], ["Worst rank"]),
      ]),
      h.p([], ["Ranks are global within the variant. An exact tie uses the color halfway across its occupied positions."]),
      h.p([], ["No observations means no evidence was submitted. Unrankable means evidence exists but cannot yield a rank."]),
    ]),
    ranks.size === 0 ? h.p([], ["No combinations can be ranked in this variant."]) : null,
    h.div([h.Class("rank-grid"), h.Role("region"), h.AriaLabel("Ranking grid"), h.Tabindex(0)], [
      h.table([h.AriaLabel("Model ranks by condition")], [
        h.thead([], [h.tr([], [
          h.th([h.Scope("col")], ["Model"]),
          ...conditions.map((condition) => h.th([h.Key(condition.id), h.Scope("col")], [conditionLabels.get(condition.id)!])),
        ])]),
        h.tbody([], models.map((model) => h.tr([h.Key(model.id)], [
          h.th([h.Scope("row")], [modelLabels.get(model.id)!]),
          ...conditions.map((condition) => {
            const key = pairKey(model.id, condition.id);
            const result = results.get(key);
            const rank = ranks.get(key);
            if (!result) return h.td([h.Key(condition.id), h.Class("rank-missing")], ["No observations"]);
            const warning = rank !== undefined && result.assessment.diagnostics.length > 0;
            const label = rank ? `Rank ${rank.rank}` : "Unrankable";
            return h.td([h.Key(condition.id)], [h.button([
              h.Type("button"),
              h.AriaPressed(key === selected ? "true" : "false"),
              h.AriaLabel(warning ? `${label}, warning` : label),
              h.Style(rank ? { backgroundColor: background(rank.position) } : {}),
              h.OnClick({ _tag: "InspectEvidence", key }),
            ], [label, warning ? h.small([], ["Warning"]) : null])]);
          }),
        ]))),
      ]),
    ]),
    h.div([h.AriaLive("polite")], [
      result && selectedModel && selectedCondition
        ? evidenceDetails(h, result.row, result.assessment, selectedModel, selectedCondition)
        : h.p([], ["Select a rank or an unrankable cell to inspect its evidence."]),
    ]),
  ]);
}

function viewReport(h: HtmlBuilder<Message>, { report, reportError, variant, selected }: Model) {
  if (!report) return h.p([h.Role(reportError ? "alert" : "status")], [reportError ?? "Loading report…"]);
  if (!report.variants.length) return h.p([], ["No evaluation variants configured for this control."]);

  const variantLabels = definitionLabels(report.variants);
  const variantId = variant ?? report.variants[0].id;
  return h.div([], [
    h.label([], ["Evaluation variant", h.select([
      h.OnChange((variant) => ({ _tag: "SelectVariant", variant })),
    ], report.variants.map((definition) => h.option([
      h.Key(definition.id), h.Value(definition.id), h.Selected(definition.id === variantId),
    ], [variantLabels.get(definition.id)!])))]),
    rankGrid(h, report, variantId, selected),
  ]);
}

export function runSingleVariant(controlId: string | null) {
  Runtime.run(Runtime.makeApplication({
    Model,
    container: document.getElementById("app"),
    init: () => ({
      model: { controls: null, error: null, report: null, reportError: null, variant: null, selected: null },
      commands: [loadControls({})],
    }),
    update: (model, message: Message) => {
      switch (message._tag) {
        case "ControlsLoaded":
          return {
            model: { ...model, controls: message.controls },
            commands: loadSelectedReport(controlId, message.controls),
          };
        case "ControlsFailed": return { model: { ...model, error: message.error } };
        case "ReportLoaded": return { model: { ...model, report: message.report } };
        case "ReportFailed": return { model: { ...model, reportError: message.reportError } };
        case "SelectVariant": return { model: { ...model, variant: message.variant, selected: null } };
        case "InspectEvidence": return { model: { ...model, selected: message.key } };
      }
    },
    view: (model, h) => reportPage(h, "rank", model, controlId, () => viewReport(h, model)),
  }));
}
