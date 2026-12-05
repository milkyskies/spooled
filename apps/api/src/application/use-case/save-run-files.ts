import { DateTime, Duration, Effect, Option, Redacted, Result } from "effect"
import type { CloudFileFailure, RunFileFilament } from "../../domain/models/run-file"
import type { RunningPrint } from "../../domain/models/running-print"
import { SlicedFileId } from "../../domain/models/sliced-file"
import { Grams } from "../../domain/models/values"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CloudFileFailed, CloudFiles } from "../../domain/services/cloud-files"
import { IdGenerator } from "../../domain/services/id-generator"
import { readSlicedPlates } from "../../domain/services/slice-info"
import { slicedFileFingerprint } from "../../domain/services/sliced-file-fingerprint"

// The printer's cloud link is signed for about an hour.
const linkLifetime = Duration.hours(1)

const maxAttempts = 3

// Only a run spooled did not start has a cloud link worth saving, and only while the link can still work.
const cloudLinkOf = (print: RunningPrint, now: Date): Option.Option<Redacted.Redacted<string>> =>
	print.run.fileUrl.pipe(
		Option.filter(
			(url) =>
				Option.isNone(print.run.startLink) &&
				URL.canParse(url) &&
				new URL(url).protocol === "https:" &&
				now.getTime() - print.run.firstSeenAt.getTime() < Duration.toMillis(linkLifetime),
		),
		Option.map((url) => Redacted.make(url)),
	)

// A file with more than one plate does not show which one runs until the run ends.
const printedPlateOf = (bytes: Uint8Array) =>
	Result.match(readSlicedPlates(bytes), {
		onFailure: () => ({ filaments: [], seconds: Option.none<number>() }),
		onSuccess: (plates) => {
			const [only, second] = plates

			if (only === undefined || second !== undefined) {
				return { filaments: [], seconds: Option.none<number>() }
			}

			return {
				filaments: only.filaments.map(
					({ type, colour, grams }): RunFileFilament => ({
						type,
						colour,
						grams: Grams.make(grams),
					}),
				),
				seconds: only.seconds,
			}
		},
	})

const keep = (print: RunningPrint, bytes: Uint8Array, at: Date) =>
	Effect.gen(function* () {
		const runFiles = yield* RunFileRepository
		const sliced = yield* SlicedFileRepository
		const transactor = yield* Transactor
		const ids = yield* IdGenerator
		const fingerprint = slicedFileFingerprint(bytes)

		if (Option.isNone(fingerprint)) return Option.some<CloudFileFailure>("not-sliced")

		const id = SlicedFileId.make(yield* ids.nextId())
		const name = Option.getOrElse(print.run.plateName, () => "print")

		yield* transactor.run(
			Effect.gen(function* () {
				const stored = yield* sliced.storeLoose(
					{ id, fingerprint: fingerprint.value, filename: `${name}.gcode.3mf`, bytes },
					at,
				)

				yield* runFiles.saveFetched(
					print.run.firstSeenAt,
					{ slicedFileId: stored.id, ...printedPlateOf(bytes) },
					at,
				)
			}),
		)

		return Option.none<CloudFileFailure>()
	})

const saveFile = (print: RunningPrint, url: Redacted.Redacted<string>, at: Date) =>
	Effect.gen(function* () {
		const runFiles = yield* RunFileRepository
		const cloud = yield* CloudFiles
		const download = yield* cloud.fetch(url).pipe(
			// A defect can carry the link in its message, so it is kept only as a failed download.
			Effect.catchDefect(() => Effect.fail(new CloudFileFailed({ kind: "network" }))),
			Effect.result,
		)
		const failure = yield* Result.match(download, {
			onFailure: ({ kind }) => Effect.succeed(Option.some(kind)),
			onSuccess: (bytes) => keep(print, bytes, at),
		})

		if (Option.isNone(failure)) return yield* Effect.logInfo("saved the file of a print")

		yield* runFiles.saveFailure(print.run.firstSeenAt, failure.value, at)
		yield* Effect.logWarning(`could not save the file of a print: ${failure.value}`)
	}).pipe(Effect.annotateLogs({ firstSeenAt: print.run.firstSeenAt.toISOString() }))

// Downloads, once, the file of each run that was started outside spooled, while its link still works.
export const saveRunFiles = Effect.gen(function* () {
	const running = yield* RunningPrintRepository
	const runFiles = yield* RunFileRepository
	const now = yield* DateTime.nowAsDate

	yield* Effect.forEach(
		yield* running.findAll(),
		(print) =>
			Effect.gen(function* () {
				const url = cloudLinkOf(print, now)

				if (Option.isNone(url)) return

				const saved = yield* runFiles.find(print.run.firstSeenAt)
				const settled = Option.exists(
					saved,
					(file) => Option.isSome(file.slicedFileId) || file.attempts >= maxAttempts,
				)

				if (settled) return

				yield* saveFile(print, url.value, now)
			}),
		{ discard: true },
	)
}).pipe(Effect.withSpan("saveRunFiles"))
