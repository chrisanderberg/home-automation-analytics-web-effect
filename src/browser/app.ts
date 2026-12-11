import { runConfiguration } from "./configuration.ts";
import { runComparison } from "./comparison.ts";
import { runSingleVariant } from "./single-variant.ts";
import "./style.css";

const search = new URLSearchParams(window.location.search);
const controlId = search.get("control");

switch (search.get("report")) {
  case "rank":
    runSingleVariant(controlId);
    break;
  case "compare":
    runComparison(controlId);
    break;
  default:
    runConfiguration(controlId);
}
