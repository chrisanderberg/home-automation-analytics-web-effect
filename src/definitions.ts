import { Schema } from "effect";

export const childCollections = ["models", "conditions", "variants"] as const;
export const Collection = Schema.Literals(["controls", ...childCollections]);
export type Collection = typeof Collection.Type;

export const identifierPattern = "[A-Za-z0-9][A-Za-z0-9_\\-]*";
export const Identifier = Schema.String.check(Schema.isPattern(new RegExp(`^${identifierPattern}$`, "u")));

const Metadata = Schema.Struct({
  name: Schema.optionalKey(Schema.NullOr(Schema.String)),
  description: Schema.optionalKey(Schema.NullOr(Schema.String)),
});
export const CreateDefinition = Schema.Struct({ id: Identifier, ...Metadata.fields });
export const EditMetadata = Metadata;

export const Definition = Schema.Struct({
  id: Identifier,
  name: Schema.NullOr(Schema.String),
  description: Schema.NullOr(Schema.String),
});
export type Definition = typeof Definition.Type;
