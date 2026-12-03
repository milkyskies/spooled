import { Option, Schema } from "effect"
import { detailOf, type Failure } from "@/models/failure"

const Shortages = Schema.Array(Schema.Struct({ productSku: Schema.String, missing: Schema.Number }))
const ProductSkus = Schema.Array(Schema.String)
const AnsweredQuestion = Schema.Struct({ answer: Schema.NullOr(Schema.String) })

export type PrintRefusal =
	| { readonly kind: "changed" }
	| { readonly kind: "ends-before-start" }
	| {
			readonly kind: "stock-gone"
			readonly shortages: ReadonlyArray<{ readonly productSku: string; readonly missing: number }>
	  }
	| { readonly kind: "set-result"; readonly productSkus: ReadonlyArray<string> }
	| { readonly kind: "nozzle-does-not-fit" }
	| { readonly kind: "wrong-link" }
	| { readonly kind: "already-answered"; readonly good: boolean }
	| {
			readonly kind: "not-found"
			readonly what: "print" | "question" | "spool" | "nozzle" | "build plate"
	  }

// A kind this screen has no words of its own for answers None, so the screen shows the failure's own message and fix.
export const refusalOf = (failure: Failure): Option.Option<PrintRefusal> => {
	switch (failure.kind) {
		case "PrintJobChanged":
			return Option.some({ kind: "changed" })
		case "PrintEndsBeforeStart":
			return Option.some({ kind: "ends-before-start" })
		case "StockAlreadyGone":
			return Option.map(detailOf(failure, "shortages", Shortages), (shortages) => ({
				kind: "stock-gone",
				shortages,
			}))
		case "SetResultLocked":
			return Option.map(detailOf(failure, "productSkus", ProductSkus), (productSkus) => ({
				kind: "set-result",
				productSkus,
			}))
		case "NozzleDoesNotFit":
			return Option.some({ kind: "nozzle-does-not-fit" })
		case "PrintQuestionRefused":
			return Option.some({ kind: "wrong-link" })
		case "PrintQuestionAnswered":
			return Option.map(detailOf(failure, "question", AnsweredQuestion), ({ answer }) => ({
				kind: "already-answered",
				good: answer === "good",
			}))
		case "PrintQuestionNotFound":
			return Option.some({ kind: "not-found", what: "question" })
		case "PrintJobNotFound":
			return Option.some({ kind: "not-found", what: "print" })
		case "SpoolNotFound":
			return Option.some({ kind: "not-found", what: "spool" })
		case "NozzleNotFound":
			return Option.some({ kind: "not-found", what: "nozzle" })
		case "BedNotFound":
			return Option.some({ kind: "not-found", what: "build plate" })
		default:
			return Option.none()
	}
}
