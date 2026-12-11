import type { Definition } from "../definitions.ts";

export function definitionLabels(definitions: readonly Definition[]) {
  const names = definitions.map(({ id, name }) => [id, name?.replace(/\s+/g, " ").trim() || id] as const);
  const labels = new Map<string, string>(names);
  const counts = new Map<string, number>();
  for (const [, name] of names) counts.set(name, (counts.get(name) ?? 0) + 1);

  for (const [id, name] of names) {
    if (counts.get(name) === 1) continue;
    let label = `${name} (${id})`;
    // A display name can itself look like a label with an appended ID.
    while (counts.has(label)) label += ` (${id})`;
    labels.set(id, label);
  }
  return labels;
}
