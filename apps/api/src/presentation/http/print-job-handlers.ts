import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { answerPrintQuestion } from "../../application/use-case/answer-print-question"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { getPrintQuestion } from "../../application/use-case/get-print-question"
import { listOpenPrintQuestions } from "../../application/use-case/list-open-print-questions"
import { listPrintJobEdits } from "../../application/use-case/list-print-job-edits"
import { listPrintJobSpoolCharges } from "../../application/use-case/list-print-job-spool-charges"
import { listPrintJobs } from "../../application/use-case/list-print-jobs"
import { recordPrintJob } from "../../application/use-case/record-print-job"
import { updatePrintJob } from "../../application/use-case/update-print-job"
import { Api } from "./api"

export const PrintJobsHandlersLive = HttpApiBuilder.group(Api, "printJobs", (handlers) =>
	handlers
		.handle("listPrintJobs", ({ query }) =>
			listPrintJobs(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getPrintJob", ({ params }) =>
			getPrintJob(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("recordPrintJob", ({ payload }) =>
			recordPrintJob(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updatePrintJob", ({ params, payload }) =>
			updatePrintJob({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("listOpenPrintQuestions", () =>
			listOpenPrintQuestions().pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getPrintQuestion", ({ params }) =>
			getPrintQuestion(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("answerPrintQuestion", ({ params, payload }) =>
			answerPrintQuestion({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("listPrintJobEdits", ({ params }) =>
			listPrintJobEdits(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("listPrintJobSpoolCharges", ({ params }) =>
			listPrintJobSpoolCharges(params).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
