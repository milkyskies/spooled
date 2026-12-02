import { asc, gte, lt } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { PrinterSample } from "../../domain/models/printer-sample"
import { PrinterSampleRepository } from "../../domain/repositories/printer-sample-repository"
import { wrapDbError } from "./query"
import { printerSampleTable } from "./schema"

export const PrinterSampleRepositoryLive = Layer.effect(
	PrinterSampleRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const insert = (sample: PrinterSample) =>
			wrapDbError(
				db
					.insert(printerSampleTable)
					.values({
						at: sample.at,
						nozzle: Option.getOrNull(sample.nozzle),
						nozzleTarget: Option.getOrNull(sample.nozzleTarget),
						bed: Option.getOrNull(sample.bed),
						bedTarget: Option.getOrNull(sample.bedTarget),
						chamber: Option.getOrNull(sample.chamber),
					})
					.onConflictDoNothing(),
			).pipe(Effect.asVoid)

		const findSince = (since: Date) =>
			wrapDbError(
				db
					.select()
					.from(printerSampleTable)
					.where(gte(printerSampleTable.at, since))
					.orderBy(asc(printerSampleTable.at)),
			).pipe(
				Effect.map((rows) =>
					rows.map(
						(row) =>
							new PrinterSample({
								at: row.at,
								nozzle: Option.fromNullishOr(row.nozzle),
								nozzleTarget: Option.fromNullishOr(row.nozzleTarget),
								bed: Option.fromNullishOr(row.bed),
								bedTarget: Option.fromNullishOr(row.bedTarget),
								chamber: Option.fromNullishOr(row.chamber),
							}),
					),
				),
			)

		const deleteBefore = (before: Date) =>
			wrapDbError(db.delete(printerSampleTable).where(lt(printerSampleTable.at, before))).pipe(
				Effect.asVoid,
			)

		return PrinterSampleRepository.of({ insert, findSince, deleteBefore })
	}),
)
