import { PrintQuestion } from "@/models/print-question"
import type {
	printJobsAnswerPrintQuestionResponseError,
	printJobsUpdatePrintJobResponseError,
	StockAlreadyGoneEncodedShortagesItem,
} from "@/services/api/_generated/spooled"

export type PrintRefusal =
	| { readonly kind: "changed" }
	| { readonly kind: "ends-before-start" }
	| {
			readonly kind: "stock-gone"
			readonly shortages: ReadonlyArray<StockAlreadyGoneEncodedShortagesItem>
	  }
	| { readonly kind: "set-result"; readonly productSkus: ReadonlyArray<string> }
	| { readonly kind: "nozzle-does-not-fit" }
	| { readonly kind: "wrong-link" }
	| { readonly kind: "already-answered"; readonly question: PrintQuestion }
	| {
			readonly kind: "not-found"
			readonly what: "print" | "question" | "spool" | "nozzle" | "build plate"
	  }

export class PrintRefused extends Error {
	override readonly name = "PrintRefused"

	constructor(readonly refusal: PrintRefusal) {
		super(`The print did not change: ${refusal.kind}`)
	}
}

export const refusalOf = (
	body:
		| printJobsUpdatePrintJobResponseError["data"]
		| printJobsAnswerPrintQuestionResponseError["data"],
): PrintRefusal => {
	switch (body._tag) {
		case "PrintJobChanged":
			return { kind: "changed" }
		case "PrintEndsBeforeStart":
			return { kind: "ends-before-start" }
		case "StockAlreadyGone":
			return { kind: "stock-gone", shortages: body.shortages }
		case "SetResultLocked":
			return { kind: "set-result", productSkus: body.productSkus }
		case "NozzleDoesNotFit":
			return { kind: "nozzle-does-not-fit" }
		case "PrintQuestionRefused":
			return { kind: "wrong-link" }
		case "PrintQuestionAnswered":
			return { kind: "already-answered", question: PrintQuestion.fromApi(body.question) }
		case "PrintQuestionNotFound":
			return { kind: "not-found", what: "question" }
		case "PrintJobNotFound":
			return { kind: "not-found", what: "print" }
		case "SpoolNotFound":
			return { kind: "not-found", what: "spool" }
		case "NozzleNotFound":
			return { kind: "not-found", what: "nozzle" }
		case "BedNotFound":
			return { kind: "not-found", what: "build plate" }
		default: {
			const exhaustive: never = body

			return exhaustive
		}
	}
}
