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
import { httpFailure } from "./http-failure"
import { pictureResponse, readPicture } from "./picture-body"

export const PrintJobsHandlersLive = HttpApiBuilder.group(Api, "printJobs", (handlers) =>
	handlers
		.handle("listPrintJobs", ({ query }) => listPrintJobs(query).pipe(Effect.mapError(httpFailure)))
		.handle("getPrintJob", ({ params }) => getPrintJob(params).pipe(Effect.mapError(httpFailure)))
		.handle("recordPrintJob", ({ payload }) =>
			recordPrintJob(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updatePrintJob", ({ params, payload }) =>
			updatePrintJob({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("listOpenPrintQuestions", () =>
			listOpenPrintQuestions().pipe(Effect.mapError(httpFailure)),
		)
		.handle("getPrintQuestion", ({ params }) =>
			getPrintQuestion(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("answerPrintQuestion", ({ params, payload }) =>
			answerPrintQuestion({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("listPrintJobEdits", ({ params }) =>
			listPrintJobEdits(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("listPrintJobSpoolCharges", ({ params }) =>
			listPrintJobSpoolCharges(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("listPrintPhotoCounts", () => listPrintPhotoCounts().pipe(Effect.mapError(httpFailure)))
		.handle("listPrintPhotos", ({ params }) =>
			listPrintPhotos(params).pipe(Effect.mapError(httpFailure)),
		)
		.handleRaw("addPrintPhoto", ({ params, request }) =>
			readPicture(request, maxPictureBytes).pipe(
				Effect.flatMap((bytes) => addPrintPhoto({ ...params, bytes })),
				Effect.mapError(httpFailure),
			),
		)
		.handle("getPrintPhoto", ({ params }) =>
			getPrintPhoto(params).pipe(Effect.map(pictureResponse), Effect.mapError(httpFailure)),
		)
		.handle("removePrintPhoto", ({ params }) =>
			removePrintPhoto(params).pipe(Effect.mapError(httpFailure)),
		),
)
