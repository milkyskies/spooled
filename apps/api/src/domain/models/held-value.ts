import { Data, Schema } from "effect"

// A value the printer gives a run, such as its task id, and how far it is known to be that run's own.
export type HeldValue<A> = Data.TaggedEnum<{
	Unknown: object
	// The printer showed it, and it can still be the value of the print before.
	Provisional: { readonly value: A }
	Confirmed: { readonly value: A }
}>

interface HeldValueDefinition extends Data.TaggedEnum.WithGenerics<1> {
	readonly taggedEnum: HeldValue<this["A"]>
}

export const HeldValue = Data.taggedEnum<HeldValueDefinition>()

export const heldValueSchema = <Value extends Schema.Top>(value: Value) =>
	Schema.TaggedUnion({ Unknown: {}, Provisional: { value }, Confirmed: { value } })
