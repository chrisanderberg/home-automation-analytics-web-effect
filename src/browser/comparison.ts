import { runReport } from "./report-page.ts";

export function runComparison(controlId: string | null) {
  runReport(controlId, "compare", "Rank movement will be available when the comparison report is implemented.");
}
