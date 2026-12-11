import { pathToFileURL } from "node:url";

export const warming = ["trial-warming", "Warm the lights", "Switch from daytime white to warm white."];
export const dimming = ["trial-dimming", "Dim the lights", "Reduce the light intensity."];
export const definitions = {
  models: [
    ["fixed", "Fixed clock", "Switch at 7 p.m. local time."],
    ["sunset", "Sunset", "Switch at local sunset."],
    ["sundial", "Sundial", "Switch at 6 p.m. local solar time."],
    ["untried", "Untried", "Switch at civil dusk."],
  ],
  conditions: [
    ["clear", "Clear", "The sky is clear."],
    ["overcast", "Overcast", "Cloud cover exceeds 75 percent."],
    ["rain", "Rain", "It is raining."],
  ],
  variants: [
    ["before", "Before", "Include eligible proposals regardless of whether they were active."],
    ["after", "After", "Include only proposals that were active."],
  ],
};

// Rows are increments in API counter order: acceptable ms, unacceptable ms, out, in.
const increments = [
  ["fixed", "clear", "before", 40, 40, 1, 1],
  ["fixed", "clear", "before", 60, 60, 0, 2],
  ["sunset", "clear", "before", 200, 100, 2, 3],
  ["sundial", "clear", "before", 100, 100, 0, 1],
  ["fixed", "overcast", "before", 100, 100, 3, 1],
  ["sunset", "overcast", "before", 0, 100, 1, 1],
  ["fixed", "clear", "after", 100, 100, 3, 1],
  ["sunset", "clear", "after", 100, 100, 1, 3],
  ["fixed", "overcast", "after", 100, 100, 4, 1],
  ["sunset", "overcast", "after", 100, 100, 0, 0],
];

export async function loadObservations(baseURL: string) {
  for (const [index, [model, condition, variant, acceptable, unacceptable, out, into]] of increments.entries()) {
    const path = `/controls/${warming[0]}/observations`;
    const response = await fetch(new URL(path, baseURL), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": `lighting-trial-${index + 1}`,
      },
      body: JSON.stringify({
        model,
        condition,
        variant,
        acceptable_holding_ms: acceptable,
        unacceptable_holding_ms: unacceptable,
        acceptable_to_unacceptable_transitions: out,
        unacceptable_to_acceptable_transitions: into,
      }),
    });
    if (response.status !== 204) {
      throw new Error(`Increment ${index + 1} returned HTTP ${response.status}: ${await response.text()}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const baseURL = process.argv[2];
  if (!baseURL) throw new Error("Pass the deployment home URL as the first argument.");
  await loadObservations(baseURL);
  console.log("Loaded the lighting observations.");
}
