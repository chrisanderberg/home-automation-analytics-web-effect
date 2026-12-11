import { Effect } from "effect";
import type { Context } from "hono";

export class RequestError extends Error {
  readonly status: 404 | 409 | 415 | 422;

  constructor(status: 404 | 409 | 415 | 422, message: string) {
    super(message);
    this.status = status;
  }
}

export function requireJson(c: Context, parse: (text: string) => unknown = JSON.parse) {
  const contentType = c.req.header("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return Effect.fail(new RequestError(415, "Use Content-Type: application/json."));
  }
  return Effect.tryPromise({
    try: async () => parse(await c.req.text()),
    catch: () => new RequestError(422, "Expected a valid JSON body."),
  });
}

export const databaseOperation = <A>(run: () => A) =>
  Effect.try({ try: run, catch: (error) => error });

export function runRequest<A>(
  c: Context,
  operation: string,
  action: Effect.Effect<A, unknown>,
  status: 200 | 201 | 204,
  render?: (value: A) => Response,
) {
  return Effect.runPromise(action.pipe(
    Effect.matchEffect({
      onSuccess: (value) => Effect.sync(() => render ? render(value) : status === 204 ? c.body(null, 204) : c.json(value, status)),
      onFailure: (error): Effect.Effect<Response> => error instanceof RequestError
        ? Effect.succeed(c.json({ error: error.message }, error.status))
        : Effect.logError(error).pipe(
          Effect.as(c.json({ error: "Unable to complete the request. See the service logs." }, 500)),
        ),
    }),
    Effect.withSpan(operation),
  ));
}
