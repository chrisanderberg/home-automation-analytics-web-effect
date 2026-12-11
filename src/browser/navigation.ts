import type { HtmlBuilder } from "foldkit/html";
import type { Definition } from "../definitions.ts";

import { definitionLabels } from "./definition-labels.ts";

const labels = {
  configuration: "Configuration",
  rank: "Rank within one variant",
  compare: "Compare two variants",
} as const;

export type ReportMode = "rank" | "compare";
type Page = keyof typeof labels;

export function controlPage(id: string, page: Page = "configuration") {
  const query = new URLSearchParams({ control: id });
  if (page !== "configuration") query.set("report", page);
  return `/?${query}`;
}

export function controlNavigation<Message>(
  h: HtmlBuilder<Message>,
  controls: readonly Definition[],
  controlId: string | null,
  page: Page = "configuration",
) {
  const names = definitionLabels(controls);
  return h.nav([h.AriaLabel("Controls")], [
    h.h2([], ["Controls"]),
    controls.length ? h.ul([], controls.map(({ id }) => h.li([h.Key(id)], [
      h.a([h.Href(controlPage(id, page)), h.AriaCurrent(id === controlId ? "page" : "false")],
        [names.get(id)!]),
    ]))) : h.p([], ["No controls yet."]),
  ]);
}

const destinations = ["configuration", "rank", "compare"] as const;

export function reportNavigation<Message>(h: HtmlBuilder<Message>, controlId: string, page: Page) {
  return h.nav([h.AriaLabel("Reports"), h.Class("report-navigation")], [
    h.ul([], destinations.map((destination) => h.li([h.Key(destination)], [
      h.a([
        h.Href(controlPage(controlId, destination)),
        h.AriaCurrent(destination === page ? "page" : "false"),
      ], [labels[destination]]),
    ]))),
  ]);
}

export function reportTitle(mode: ReportMode) {
  return labels[mode];
}

export function appHeader<Message>(h: HtmlBuilder<Message>) {
  return h.header([], [h.div([h.Class("frame")], [
    "Home Automation Analytics",
  ])]);
}
