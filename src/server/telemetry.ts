import { Effect, Logger } from "effect";
import type { Context } from "hono";

export class RequestError extends Error {
  readonly status: 404 | 409 | 415 | 422;

  constructor(status: 404 | 409 | 415 | 422, message: string) {
    super(message);
    this.status = status;
  }
}

const jsonLogger = Logger.layer([Logger.consoleJson]);

export const diagnostic = (event: string, fields: Record<string, unknown> = {}) =>
  Effect.gen(function* () {
    const span = yield* Effect.currentSpan;
    yield* Effect.logInfo(event).pipe(Effect.annotateLogs({
      ...fields,
      traceId: span.traceId,
      spanId: span.spanId,
      span: span.name,
    }));
  }).pipe(Effect.orDie);

export function runRequest<A>(c: Context, operation: string, action: Effect.Effect<A, unknown>, success: 200 | 201) {
  const execute = Effect.gen(function* () {
    const root = yield* Effect.currentSpan;
    c.header("X-Trace-Id", root.traceId);
    yield* diagnostic("http.request", { method: c.req.method, path: c.req.path });

    const outcome = yield* action.pipe(
      Effect.tap(() => diagnostic("effect.completed")),
      Effect.tapError((error) => diagnostic("effect.failed", {
        reason: error instanceof Error ? error.message : String(error),
      })),
      Effect.withSpan(operation),
      Effect.result,
    );

    if (outcome._tag === "Success") {
      yield* diagnostic("http.response", { status: success });
      return c.json(outcome.success, success);
    }
    const error = outcome.failure;
    if (error instanceof RequestError) {
      yield* diagnostic("http.rejected", { status: error.status, reason: error.message });
      return c.json({ error: error.message }, error.status);
    }
    yield* diagnostic("http.failed", { status: 500 });
    return c.json({ error: "Unable to complete the request. See the service logs." }, 500);
  }).pipe(Effect.withSpan("http"), Effect.provide(jsonLogger), Effect.orDie);

  return Effect.runPromise(execute);
}
