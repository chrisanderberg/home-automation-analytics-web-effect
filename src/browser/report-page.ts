import type { Html, HtmlBuilder } from "foldkit/html";
import type { Definition } from "../definitions.ts";
import { definitionLabels } from "./definition-labels.ts";
import { appHeader, controlNavigation, reportNavigation, reportTitle, type ReportMode } from "./navigation.ts";

export function reportPage<Message>(
  h: HtmlBuilder<Message>,
  mode: ReportMode,
  { controls, error }: { controls: readonly Definition[] | null; error: string | null },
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
              h.h2([], [definitionLabels(controls).get(selected.id)!]),
              reportNavigation(h, selected.id, mode),
              report(selected),
            ]) : h.p([], [controlId ? "Control does not exist. Select a listed control." : "Select a control to view its reports."]),
          ]),
        ]) : h.p([h.Role(error ? "alert" : "status")], [error ?? "Loading controls…"]),
      ]),
    ]),
  };
}
