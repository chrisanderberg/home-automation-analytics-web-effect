import { Effect, Schema } from "effect";
import { Command, Runtime, type Update } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";
import { childCollections, Collection, Definition, identifierPattern } from "../definitions.ts";
import { runRanking } from "./ranking.ts";
import { controlPath, json } from "./http.ts";
import { ComparisonState, ComparisonMessage, initialComparison, updateComparison, comparisonView } from "./comparison.ts";
import "./style.css";

const labels = {
  controls: ["control", "Controls"],
  models: ["model", "Models"],
  conditions: ["condition", "Conditions"],
  variants: ["evaluation variant", "Evaluation variants"],
} as const;

const MetadataField = Schema.Literals(["name", "description", "id"]);
const Editor = Schema.Struct({
  collection: Collection,
  originalId: Schema.NullOr(Schema.String),
  id: Schema.String,
  name: Schema.String,
  description: Schema.String,
});
type Editor = typeof Editor.Type;

const Catalog = Schema.Struct({
  controls: Schema.Array(Definition),
  models: Schema.Array(Definition),
  conditions: Schema.Array(Definition),
  variants: Schema.Array(Definition),
});
const Model = Schema.Struct({
  comparison: ComparisonState,
  catalog: Schema.NullOr(Catalog),
  controlId: Schema.NullOr(Schema.String),
  editor: Schema.NullOr(Editor),
  pending: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
});
type Model = typeof Model.Type;

const Loaded = Schema.TaggedStruct("Loaded", { catalog: Catalog });
const Failed = Schema.TaggedStruct("Failed", { message: Schema.String });
const Saved = Schema.TaggedStruct("Saved", {});
const Edit = Schema.TaggedStruct("Edit", { collection: Collection, definition: Schema.NullOr(Definition) });
const Changed = Schema.TaggedStruct("Changed", { field: MetadataField, value: Schema.String });
const Message = Schema.Union([
  ComparisonMessage, Loaded, Failed, Saved, Edit, Changed, Schema.TaggedStruct("Submit", {}), Schema.TaggedStruct("Cancel", {}),
]);
export type Message = typeof Message.Type;

const controlPage = (id: string) => `/?control=${encodeURIComponent(id)}`;
const controlsPath = "/controls";
const itemList = Schema.decodeUnknownSync(Schema.Array(Definition));

const failure = (error: unknown): typeof Failed.Type =>
  ({ _tag: "Failed", message: error instanceof Error ? error.message : String(error) });

const loadCatalog = Command.define("LoadCatalog", {
  args: { controlId: Model.fields.controlId },
  messages: [Loaded, Failed],
  execute: ({ controlId }) => Effect.tryPromise({
    try: async (signal) => {
      const controls = itemList(await json(controlsPath, signal));
      if (!controlId || !controls.some(({ id }) => id === controlId)) {
        return { _tag: "Loaded" as const, catalog: { controls, models: [], conditions: [], variants: [] } };
      }
      const [models, conditions, variants] = await Promise.all(childCollections.map(async (kind) =>
        itemList(await json(`${controlPath(controlId)}/${kind}`, signal)),
      ));
      return { _tag: "Loaded" as const, catalog: { controls, models, conditions, variants } };
    },
    catch: failure,
  }).pipe(Effect.catch(Effect.succeed)),
});

const saveDefinition = Command.define("SaveDefinition", {
  args: { editor: Editor, controlId: Model.fields.controlId },
  messages: [Saved, Failed],
  execute: ({ editor, controlId }) => Effect.tryPromise({
    try: async (signal) => {
      const { collection, originalId, id, name, description } = editor;
      if (collection !== "controls" && !controlId) throw new Error("Select a control before saving a definition.");
      const base = collection === "controls" || !controlId ? controlsPath : `${controlPath(controlId)}/${collection}`;
      const path = originalId ? `${base}/${encodeURIComponent(originalId)}` : base;
      const metadata = { name: name || null, description: description || null };
      await json(path, signal, {
        method: originalId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(originalId ? metadata : { id, ...metadata }),
      });
      window.location.assign(controlPage(collection === "controls" ? id : controlId ?? id));
      return { _tag: "Saved" as const };
    },
    catch: failure,
  }).pipe(Effect.catch(Effect.succeed)),
});

function editorFor(collection: Collection, definition: Definition | null): Editor {
  return {
    collection,
    originalId: definition?.id ?? null,
    id: definition?.id ?? "",
    name: definition?.name ?? "",
    description: definition?.description ?? "",
  };
}

function update(model: Model, message: Message): Update.Return<Model, Message> {
  switch (message._tag) {
    case "ComparisonSelected":
    case "ComparisonRequested":
    case "ComparisonLoaded":
    case "ComparisonFailed": {
      const result = updateComparison(model.comparison, message, model.controlId);
      return { model: { ...model, comparison: result.model }, commands: result.commands };
    }
    case "Loaded":
      return { model: { ...model, catalog: message.catalog } };
    case "Failed":
      return { model: { ...model, pending: false, error: message.message } };
    case "Edit":
      return { model: { ...model, editor: editorFor(message.collection, message.definition), error: null } };
    case "Changed":
      return model.editor
        ? { model: { ...model, editor: { ...model.editor, [message.field]: message.value } } }
        : { model };
    case "Cancel":
      return { model: { ...model, editor: null, error: null } };
    case "Submit":
      return model.editor && !model.pending
        ? {
          model: { ...model, pending: true, error: null },
          commands: [saveDefinition({ editor: model.editor, controlId: model.controlId })],
        }
        : { model };
    case "Saved":
      return { model };
  }
}

function editorView(h: HtmlBuilder<Message>, editor: Editor, pending: boolean, error: string | null) {
  const { collection, originalId } = editor;
  const label = originalId ? `Edit ${labels[collection][0]}` : `Create ${labels[collection][0]}`;
  const changed = (field: typeof MetadataField.Type) => h.OnInput((value) => ({ _tag: "Changed", field, value }));
  return h.form([h.AriaLabel(label), h.OnSubmit({ _tag: "Submit" })], [
    h.fieldset([h.Disabled(pending)], [
      h.legend([], [label]),
      originalId
        ? h.p([], [h.code([], [originalId])])
        : h.label([], ["Identifier", h.input([
          h.Required(true), h.Pattern(identifierPattern), h.Value(editor.id), changed("id"),
        ])]),
      h.label([], ["Name", h.input([h.Value(editor.name), changed("name")])]),
      h.label([], ["Description", h.textarea([h.Rows(3), h.Value(editor.description), changed("description")])]),
      error ? h.p([h.Role("alert"), h.Class("error")], [error]) : null,
      h.div([h.Class("actions")], [
        h.button([h.Type("submit"), h.Class("primary")], [pending ? "Saving…" : originalId ? "Save metadata" : label]),
        h.button([h.Type("button"), h.OnClick({ _tag: "Cancel" })], ["Cancel"]),
      ]),
    ]),
  ]);
}

function addButton(h: HtmlBuilder<Message>, collection: Collection, pending: boolean) {
  return h.button([
    h.Type("button"), h.Disabled(pending), h.OnClick({ _tag: "Edit", collection, definition: null }),
  ], [`Add ${labels[collection][0]}`]);
}

function definitionDetails(h: HtmlBuilder<Message>, collection: Collection, definition: Definition, pending: boolean) {
  return [
    h.code([], [definition.id]),
    definition.description ? h.p([h.Class("description")], [definition.description]) : null,
    h.button([
      h.Type("button"), h.Disabled(pending), h.OnClick({ _tag: "Edit", collection, definition }),
      h.AriaLabel(`Edit ${labels[collection][0]} ${definition.name || definition.id}`),
    ], ["Edit metadata"]),
  ];
}

function view(model: Model, h: HtmlBuilder<Message>) {
  const { catalog, controlId, editor, pending, error } = model;
  const selected = catalog?.controls.find(({ id }) => id === controlId);
  return {
    title: "Configuration | Home Automation Analytics",
    body: h.div([], [
      h.header([], [h.div([h.Class("frame report-header")], [
        "Home Automation Analytics",
        h.a([h.Href(controlId ? `/reports?control=${encodeURIComponent(controlId)}` : "/reports")], ["Reports"]),
      ])]),
      h.main([h.Class("frame")], [
        h.h1([], ["Experiment configuration"]),
        !catalog
          ? h.p([h.Role(error ? "alert" : "status")], [error ?? "Loading configuration…"])
          : h.div([h.Class("workspace")], [
            h.aside([], [
              h.nav([h.AriaLabel("Controls")], [
                h.h2([], ["Controls"]),
                catalog.controls.length ? h.ul([], catalog.controls.map((control) => h.li([h.Key(control.id)], [
                  h.a([h.Href(controlPage(control.id)), h.AriaCurrent(control.id === controlId ? "page" : "false")],
                    [control.name || control.id]),
                ]))) : h.p([], ["No controls yet."]),
              ]),
              editor?.collection === "controls" && !editor.originalId ? null : addButton(h, "controls", pending),
              editor?.collection === "controls" && !editor.originalId ? editorView(h, editor, pending, error) : null,
            ]),
            h.div([h.Class("details")], [
              !selected
                ? h.p([], [controlId ? "Control does not exist. Select a listed control." : "Select a control to manage its definitions."])
                : h.section([h.Class("control")], [
                  h.h2([], [selected.name || selected.id]),
                  ...definitionDetails(h, "controls", selected, pending),
                  editor?.collection === "controls" && editor.originalId ? editorView(h, editor, pending, error) : null,
                ]),
              selected ? comparisonView(h, model.comparison, catalog.variants) : null,
              ...(selected ? childCollections.map((collection) => h.section([
                h.Key(collection), h.Class("collection"), h.AriaLabel(labels[collection][1]),
              ], [
                h.div([h.Class("section-heading")], [
                  h.h3([], [labels[collection][1]]),
                  addButton(h, collection, pending),
                ]),
                editor?.collection === collection ? editorView(h, editor, pending, error) : null,
                catalog[collection].length
                  ? h.ul([h.Class("definitions")], catalog[collection].map((item) => h.li([h.Key(item.id)], [
                    h.h4([], [item.name || item.id]),
                    ...definitionDetails(h, collection, item, pending),
                  ])))
                  : h.p([], [`No ${labels[collection][1].toLowerCase()} yet.`]),
              ])) : []),
            ]),
          ]),
      ]),
    ]),
  };
}

const controlId = new URLSearchParams(window.location.search).get("control");
function runConfiguration() {
  Runtime.run(Runtime.makeApplication({
    Model,
    container: document.getElementById("app"),
    init: (): Update.Return<Model, Message> => ({
      model: {
        comparison: initialComparison,
        catalog: null,
        controlId,
        editor: controlId === null ? editorFor("controls", null) : null,
        pending: false,
        error: null,
      },
      commands: [loadCatalog({ controlId })],
    }),
    update,
    view,
  }));
}

if (window.location.pathname === "/reports") runRanking();
else runConfiguration();
