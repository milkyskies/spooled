import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import {
	AnswerPrintQuestionInput,
	answerPrintQuestion,
} from "../../application/use-case/answer-print-question"
import { askAboutPrint } from "../../application/use-case/ask-about-print"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { getPrintJob } from "../../application/use-case/get-print-job"
import { getPrintQuestion } from "../../application/use-case/get-print-question"
import { listOpenPrintQuestions } from "../../application/use-case/list-open-print-questions"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { UpdatePrintJobInput, updatePrintJob } from "../../application/use-case/update-print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintQuestionRepository } from "../../domain/repositories/print-question-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const addProduct = decoded(CreateProductInput, createProduct)
const addPlate = decoded(CreatePlateInput, createPlate)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)
const answerSeeing = decoded(AnswerPrintQuestionInput, answerPrintQuestion)

type AnswerFields = Omit<typeof AnswerPrintQuestionInput.Encoded, "seenUpdatedAt"> & {
	readonly seenUpdatedAt?: string
}

// A page shows the print before it answers, so an answer names the updatedAt it showed unless a test says another.
const answer = (input: AnswerFields) =>
	Effect.gen(function* () {
		const shown = yield* getPrintJob({ id: PrintJobId.make(input.id) })

		return yield* answerSeeing({ seenUpdatedAt: shown.updatedAt.toISOString(), ...input })
	})
const correct = decoded(UpdatePrintJobInput, updatePrintJob)

// A print the printer called failed at 20 g of a plate that makes two hooks, and the question asked about it.
const askedPrint = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "hooks", name: "Hooks" })
	yield* addFilament({
		key: "petg-white",
		productLine: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
	})

	const spool = yield* buySpool({
		filamentKey: "petg-white",
		shop: "Amazon",
		purchasedOn: "2026-11-20",
		priceYen: 2000,
		netGrams: 1000,
	})

	yield* addProduct({ designSlug: "hooks", sku: "HOOK", name: "Hook", stockTarget: 2 })
	yield* addPlate({
		designSlug: "hooks",
		name: "pair",
		outputs: [{ productSku: "HOOK", quantity: 2 }],
		filaments: [{ filamentKey: "petg-white", grams: 38 }],
	})

	const job = yield* recordJob({
		startedAt: "2026-12-01T10:00:00Z",
		finishedAt: "2026-12-01T12:00:00Z",
		minutes: 120,
		plate: "pair",
		outcome: "failed",
		purpose: "stock",
		source: "printer",
		printerJobId: "printer-1",
		filaments: [{ spoolId: spool.id, grams: 20 }],
	})
	const transactor = yield* Transactor
	const token = yield* transactor.run(askAboutPrint(job.id))

	return { job, token: Option.getOrThrow(token) }
})

const hooksInStock = Effect.gen(function* () {
	const stock = yield* StockRepository
	const rows = yield* stock.findStock({})

	return rows.map((row) => row.quantity)
})

const weights = Effect.gen(function* () {
	const spools = yield* SpoolRepository

	return (yield* spools.findAll({})).map((spool) => spool.remainingGrams)
})

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"the question after a print, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("is open after the print is recorded, and asked once", () =>
				Effect.gen(function* () {
					const { job } = yield* askedPrint
					const again = yield* (yield* Transactor).run(askAboutPrint(job.id))
					const open = yield* listOpenPrintQuestions()

					expect(open.map((question) => question.printJobId)).toStrictEqual([job.id])
					expect(Option.isSome(again)).toBe(true)
					expect((yield* getPrintQuestion({ id: job.id })).answer).toStrictEqual(Option.none())
				}),
			)

			it.effect("turns a failed print good through the correction: stock follows, grams stay", () =>
				Effect.gen(function* () {
					const { job, token } = yield* askedPrint
					const { question, print } = yield* answer({ id: job.id, answer: "good", token })

					expect(print).toMatchObject({ outcome: "success", failureReason: Option.none() })
					expect(Option.isSome(print.edit)).toBe(true)
					expect(question.answer).toStrictEqual(Option.some("good"))
					expect(yield* hooksInStock).toStrictEqual([2])
					expect(yield* weights).toStrictEqual([980])
					expect(yield* listOpenPrintQuestions()).toStrictEqual([])
				}),
			)

			it.effect(
				"keeps the first answer, shows it to the second, and lets it be replaced by name",
				() =>
					Effect.gen(function* () {
						const { job, token } = yield* askedPrint
						const first = yield* answer({ id: job.id, answer: "good", token })
						const second = yield* answer({
							id: job.id,
							answer: "failed",
							failureReason: "Came loose.",
							token,
						}).pipe(Effect.flip)

						expect(second).toMatchObject({
							_tag: "PrintQuestionAnswered",
							question: { answer: Option.some("good") },
						})

						const withoutName = yield* answer({ id: job.id, answer: "failed" }).pipe(Effect.flip)

						expect(withoutName._tag).toBe("PrintQuestionAnswered")

						const answeredAt = Option.getOrThrow(first.question.answeredAt)
						const replaced = yield* answer({
							id: job.id,
							answer: "failed",
							failureReason: "Came loose.",
							replaces: answeredAt.toISOString(),
						}).pipe(Effect.provideService(CurrentActor, { name: "owner-app" }))

						expect(replaced.print).toMatchObject({
							outcome: "failed",
							failureReason: Option.some("Came loose."),
						})
						expect(replaced.question).toMatchObject({
							answer: Option.some("failed"),
							answeredBy: Option.some("owner-app"),
						})
						expect(yield* hooksInStock).toStrictEqual([0])
					}),
			)

			it.effect("refuses another print's token, and a link that has already given its answer", () =>
				Effect.gen(function* () {
					const { job, token } = yield* askedPrint
					const wrong = yield* answer({ id: job.id, answer: "good", token: "other" }).pipe(
						Effect.flip,
					)

					expect(wrong._tag).toBe("PrintQuestionRefused")
					expect(yield* hooksInStock).toStrictEqual([0])

					const first = yield* answer({ id: job.id, answer: "good", token })
					const replaceByLink = yield* answer({
						id: job.id,
						answer: "failed",
						token,
						replaces: Option.getOrThrow(first.question.answeredAt).toISOString(),
					}).pipe(Effect.flip)

					expect(replaceByLink._tag).toBe("PrintQuestionAnswered")
				}),
			)

			it.effect("keeps a cancel as a cancel when the owner says it failed", () =>
				Effect.gen(function* () {
					const { job } = yield* askedPrint
					const repository = yield* PrintQuestionRepository

					expect(Option.isSome(yield* repository.find(job.id))).toBe(true)

					const { print } = yield* answer({
						id: job.id,
						answer: "failed",
						failureReason: " Stringing. ",
					})

					expect(print).toMatchObject({
						outcome: "failed",
						failureReason: Option.some("Stringing."),
					})
					expect(yield* hooksInStock).toStrictEqual([0])
				}),
			)

			it.effect("lets a result edited by hand win, and closes the question", () =>
				Effect.gen(function* () {
					const { job, token } = yield* askedPrint
					const edited = yield* correct({
						id: job.id,
						seenUpdatedAt: job.updatedAt.toISOString(),
						outcome: "cancelled",
						failureReason: "spaghetti",
					})
					const question = yield* getPrintQuestion({ id: job.id })
					const late = yield* answer({ id: job.id, answer: "good", token }).pipe(Effect.flip)

					expect(edited.outcome).toBe("cancelled")
					expect(question.answer).toStrictEqual(Option.some("failed"))
					expect(late).toMatchObject({
						_tag: "PrintQuestionAnswered",
						question: { answer: Option.some("failed") },
					})
					expect(yield* hooksInStock).toStrictEqual([0])
					expect(yield* listOpenPrintQuestions()).toStrictEqual([])
				}),
			)

			it.effect("refuses an answer about a print that changed after the page showed it", () =>
				Effect.gen(function* () {
					const { job, token } = yield* askedPrint
					const shown = yield* getPrintJob({ id: job.id })

					yield* correct({
						id: job.id,
						seenUpdatedAt: shown.updatedAt.toISOString(),
						notes: "Brim was removed.",
					})

					const refused = yield* answer({
						id: job.id,
						answer: "good",
						token,
						seenUpdatedAt: shown.updatedAt.toISOString(),
					}).pipe(Effect.flip)
					const stillOpen = yield* getPrintQuestion({ id: job.id })

					expect(refused._tag).toBe("PrintJobChanged")
					expect(stillOpen.answer).toStrictEqual(Option.none())
					expect((yield* getPrintJob({ id: job.id })).outcome).toBe("failed")
					expect(yield* hooksInStock).toStrictEqual([0])
				}),
			)
		})
	},
)
