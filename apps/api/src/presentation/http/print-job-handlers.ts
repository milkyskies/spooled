import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { addPrintPhoto } from "../../application/use-case/add-print-photo"
import { answerPrintQuestion } from "../../application/use-case/answer-print-question"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { getPrintPhoto } from "../../application/use-case/get-print-photo"
import { getPrintQuestion } from "../../application/use-case/get-print-question"
import { listOpenPrintQuestions } from "../../application/use-case/list-open-print-questions"
import { listPrintJobEdits } from "../../application/use-case/list-print-job-edits"
import { listPrintJobSpoolCharges } from "../../application/use-case/list-print-job-spool-charges"
import { listPrintJobs } from "../../application/use-case/list-print-jobs"
import { listPrintPhotoCounts } from "../../application/use-case/list-print-photo-counts"
import { listPrintPhotos } from "../../application/use-case/list-print-photos"
import { recordPrintJob } from "../../application/use-case/record-print-job"
import { removePrintPhoto } from "../../application/use-case/remove-print-photo"
import { updatePrintJob } from "../../application/use-case/update-print-job"
import { maxPictureBytes } from "../../domain/models/design-picture"
import { Api } from "./api"
import { pictureResponse, readPicture } from "./picture-body"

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
		)
		.handle("listPrintPhotoCounts", () =>
			listPrintPhotoCounts().pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("listPrintPhotos", ({ params }) =>
			listPrintPhotos(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handleRaw("addPrintPhoto", ({ params, request }) =>
			readPicture(request, maxPictureBytes).pipe(
				Effect.flatMap((bytes) => addPrintPhoto({ ...params, bytes })),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getPrintPhoto", ({ params }) =>
			getPrintPhoto(params).pipe(
				Effect.map(pictureResponse),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("removePrintPhoto", ({ params }) =>
			removePrintPhoto(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
