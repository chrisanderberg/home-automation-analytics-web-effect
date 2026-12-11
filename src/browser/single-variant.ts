import { runReport } from "./report-page.ts";

export function runSingleVariant(controlId: string | null) {
  runReport(controlId, "rank", "Rank results will be available when the single-variant report is implemented.");
}
