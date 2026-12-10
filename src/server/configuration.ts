import type { DatabaseSync } from "node:sqlite";
import { Effect, Schema } from "effect";
import type { Context, Hono } from "hono";
import { childCollections, CreateDefinition, EditMetadata, type Collection, Definition } from "../definitions.ts";
import { diagnostic, RequestError, runRequest } from "./telemetry.ts";

type Scope = { collection: Collection; controlId?: string };

const strict = { onExcessProperty: "error" } as const;
const decodeCreate = Schema.decodeUnknownEffect(CreateDefinition, strict);
const decodeEdit = Schema.decodeUnknownEffect(EditMetadata, strict);
const requireJson = (c: Context) => {
  const mediaType = c.req.header("content-type")?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return Effect.fail(new RequestError(415, "Use Content-Type: application/json."));
  }
  return Effect.tryPromise({
    try: () => c.req.json<unknown>(),
    catch: () => new RequestError(422, "Expected a valid JSON body."),
  });
};

function requireControl(db: DatabaseSync, { controlId }: Scope) {
  if (controlId !== undefined && !db.prepare("SELECT 1 FROM controls WHERE id = ?").get(controlId)) {
    throw new RequestError(404, "Control does not exist.");
  }
}

function list(db: DatabaseSync, scope: Scope) {
  requireControl(db, scope);
  const { collection, controlId } = scope;
  return controlId === undefined
    ? db.prepare("SELECT id, name, description FROM controls ORDER BY id").all()
    : db.prepare(`SELECT id, name, description FROM ${collection} WHERE control_id = ? ORDER BY id`).all(controlId);
}

function find(db: DatabaseSync, { collection, controlId }: Scope, id: string): Definition {
  const row = controlId === undefined
    ? db.prepare("SELECT id, name, description FROM controls WHERE id = ?").get(id)
    : db.prepare(`SELECT id, name, description FROM ${collection} WHERE control_id = ? AND id = ?`).get(controlId, id);
  if (!row) throw new RequestError(404, "Definition does not exist.");
  return Schema.decodeUnknownSync(Definition)(row);
}

function insert(db: DatabaseSync, scope: Scope, item: Definition) {
  requireControl(db, scope);
  const { collection, controlId } = scope;
  const { id, name, description } = item;
  const result = controlId === undefined
    ? db.prepare("INSERT INTO controls (id, name, description) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").run(id, name, description)
    : db.prepare(`INSERT INTO ${collection} (control_id, id, name, description) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING`)
      .run(controlId, id, name, description);
  if (!result.changes) throw new RequestError(409, "Identifier already exists. Choose a different identifier.");
}

function edit(db: DatabaseSync, scope: Scope, id: string, metadata: typeof EditMetadata.Type) {
  requireControl(db, scope);
  const { collection, controlId } = scope;
  const assignments = `
    name = CASE WHEN ? THEN ? ELSE name END,
    description = CASE WHEN ? THEN ? ELSE description END
  `;
  const values = ["name" in metadata ? 1 : 0, metadata.name ?? null,
    "description" in metadata ? 1 : 0, metadata.description ?? null] as const;
  const row = controlId === undefined
    ? db.prepare(`UPDATE controls SET ${assignments} WHERE id = ? RETURNING id, name, description`).get(...values, id)
    : db.prepare(`UPDATE ${collection} SET ${assignments} WHERE control_id = ? AND id = ?
      RETURNING id, name, description`).get(...values, controlId, id);
  if (!row) throw new RequestError(404, "Definition does not exist.");
  return Schema.decodeUnknownSync(Definition)(row);
}

const databaseOperation = <A>(operation: string, scope: Scope, run: () => A, id?: string) =>
  Effect.try({
    try: run,
    catch: (error) => error,
  }).pipe(
    Effect.tap(() => diagnostic("sqlite.completed", { operation, ...scope, id })),
    Effect.withSpan(`sqlite.${operation}.${scope.collection}`),
  );

function definitionRoutes(app: Hono, db: DatabaseSync, path: string, scopeFor: (c: Context) => Scope) {
  app.get(path, (c) => {
    const scope = scopeFor(c);
    return runRequest(c, `list.${scope.collection}`, databaseOperation("list", scope, () => list(db, scope)), 200);
  });
  app.post(path, (c) => {
    const scope = scopeFor(c);
    const create = Effect.gen(function* () {
      const body = yield* requireJson(c);
      const payload = yield* decodeCreate(body).pipe(Effect.mapError((error) =>
        new RequestError(422, `Invalid definition. ${error.message}`),
      ));
      const item = { id: payload.id, name: payload.name ?? null, description: payload.description ?? null };
      yield* databaseOperation("insert", scope, () => insert(db, scope, item), item.id);
      return item;
    });
    return runRequest(c, `create.${scope.collection}`, create, 201);
  });
  const itemPath = `${path}/:id`;
  app.get(itemPath, (c) => {
    const scope = scopeFor(c);
    const id = c.req.param("id")!;
    return runRequest(c, `get.${scope.collection}`, databaseOperation("get", scope, () => {
      requireControl(db, scope);
      return find(db, scope, id);
    }, id), 200);
  });
  app.patch(itemPath, (c) => {
    const scope = scopeFor(c);
    const id = c.req.param("id")!;
    const update = Effect.gen(function* () {
      const body = yield* requireJson(c);
      const metadata = yield* decodeEdit(body).pipe(Effect.mapError((error) =>
        new RequestError(422, `Invalid metadata. ${error.message}`),
      ));
      return yield* databaseOperation("update", scope, () => edit(db, scope, id, metadata), id);
    });
    return runRequest(c, `edit.${scope.collection}`, update, 200);
  });
}

export function registerConfiguration(app: Hono, db: DatabaseSync) {
  definitionRoutes(app, db, "/controls", () => ({ collection: "controls" }));
  for (const collection of childCollections) {
    definitionRoutes(app, db, `/controls/:control/${collection}`, (c) => ({
      collection,
      controlId: c.req.param("control")!,
    }));
  }
}
