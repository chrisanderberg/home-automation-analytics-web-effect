import { Schema } from "effect";
import { Definition, type childCollections } from "../definitions.ts";

export const controlsPath = "/controls";
export const controlPath = (id: string) => `${controlsPath}/${encodeURIComponent(id)}`;

export async function request(path: string, signal: AbortSignal, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, { ...init, signal });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message = body && typeof body === "object" && "error" in body && typeof body.error === "string"
      ? body.error
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return response;
}

async function json(path: string, signal: AbortSignal): Promise<unknown> {
  return (await request(path, signal)).json();
}

export const Definitions = Schema.Array(Definition);
const decodeDefinitions = Schema.decodeUnknownSync(Definitions);

export async function listDefinitions(
  controlId: string, collection: typeof childCollections[number], signal: AbortSignal,
) {
  return decodeDefinitions(await json(`${controlPath(controlId)}/${collection}`, signal));
}

export async function listControls(signal: AbortSignal) {
  return decodeDefinitions(await json(controlsPath, signal));
}

export const failureMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
