import { Context, type Effect, type Option } from "effect"
import type { PrintJobId } from "../models/print-job-id"
import type { PrintQuestion, QuestionAnswer } from "../models/print-question"
import type { DbError } from "./db-error"

export class PrintQuestionRepository extends Context.Service<
	PrintQuestionRepository,
	{
		// A print is asked about once, so a second ask changes nothing.
		readonly insert: (printJobId: PrintJobId, token: string) => Effect.Effect<void, DbError>
		readonly find: (printJobId: PrintJobId) => Effect.Effect<Option.Option<PrintQuestion>, DbError>
		// Locks the question's row until the surrounding transaction ends, so two answers cannot both be the first.
		readonly findForUpdate: (
			printJobId: PrintJobId,
		) => Effect.Effect<Option.Option<PrintQuestion>, DbError>
		// The token of the question, which only the alert's link carries.
		readonly tokenOf: (printJobId: PrintJobId) => Effect.Effect<Option.Option<string>, DbError>
		// The questions nobody has answered, newest print first.
		readonly findOpen: () => Effect.Effect<ReadonlyArray<PrintQuestion>, DbError>
		readonly answer: (
			printJobId: PrintJobId,
			given: { readonly answer: QuestionAnswer; readonly by: string; readonly at: Date },
		) => Effect.Effect<void, DbError>
	}
>()("PrintQuestionRepository") {}
