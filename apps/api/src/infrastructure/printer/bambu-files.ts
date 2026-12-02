import { Writable } from "node:stream"
import { Client, FTPError } from "basic-ftp"
import { Data, Effect, Layer, Option, Redacted, Ref, Result, Schedule } from "effect"
import type { PrintFile } from "../../domain/models/finished-print"
import type { LayerFeed } from "../../domain/models/layer-feed"
import type { SlicedFilament } from "../../domain/models/sliced-filament"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import type { PrinterConnection } from "../config"
import { readLayerFeed } from "./layer-feed"
import { printFilePaths } from "./print-file-paths"
import { readPrintedPlate, type SlicedPlate } from "./slice-info"

class FtpFailed extends Data.TaggedError("FtpFailed")<{ readonly cause: unknown }> {}

// FTP's reply for a file that is not there.
const fileMissing = 550

const attempt = <A>(run: () => Promise<A>) =>
	Effect.tryPromise({ try: run, catch: (cause) => new FtpFailed({ cause }) })

const connect = ({ host, accessCode }: PrinterConnection) =>
	Effect.gen(function* () {
		const client = yield* Effect.acquireRelease(
			Effect.sync(() => new Client(30_000)),
			(open) => Effect.sync(() => open.close()),
		)

		yield* attempt(() =>
			client.access({
				host,
				port: 990,
				user: "bblp",
				password: Redacted.value(accessCode),
				secure: "implicit",
				// The printer's certificate is signed by Bambu's own authority and names its serial number, not its address. TLS 1.3 breaks the session reuse the data connection needs.
				secureOptions: { rejectUnauthorized: false, maxVersion: "TLSv1.2" },
			}),
		)

		return client
	})

// None means the printer has no file at the path.
const download = (client: Client, path: string) =>
	attempt(async () => {
		const chunks: Array<Uint8Array> = []
		const sink = new Writable({
			write(chunk: Uint8Array, _encoding, done) {
				chunks.push(chunk)
				done()
			},
		})

		await client.downloadTo(sink, path)

		return Buffer.concat(chunks)
	}).pipe(
		Effect.map(Option.some),
		Effect.catchIf(
			({ cause }) => cause instanceof FTPError && cause.code === fileMissing,
			() => Effect.succeedNone,
		),
	)

// What is taken from the archive once its printed plate is found.
type Take<A> = (archive: Uint8Array, plate: SlicedPlate) => Result.Result<A, SliceUnavailable>

const takeFilaments: Take<ReadonlyArray<SlicedFilament>> = (_archive, plate) =>
	Result.succeed(plate.filaments)

const takeLayers =
	(file: PrintFile): Take<LayerFeed> =>
	(archive, plate) =>
		readLayerFeed(
			archive,
			file.plateIndex,
			plate.filaments.map(({ id }) => id),
		).pipe(Result.mapError((reason) => new SliceUnavailable({ kind: "unread", reason })))

// The doubt is held outside, so that a later failure of the connection cannot lose it.
const findPlate = <A>(
	connection: PrinterConnection,
	file: PrintFile,
	paths: ReadonlyArray<string>,
	doubt: Ref.Ref<Option.Option<SliceUnavailable>>,
	take: Take<A>,
) =>
	Effect.gen(function* () {
		const client = yield* connect(connection)
		let unread = new SliceUnavailable({
			kind: "unread",
			reason: `no file was found at ${paths.join(" or ")}`,
		})

		for (const path of paths) {
			const archive = yield* download(client, path)

			if (Option.isNone(archive)) continue

			const plate = readPrintedPlate(path, archive.value, file.plateIndex)

			if (Result.isSuccess(plate)) {
				const taken = take(archive.value, plate.success)

				if (Result.isSuccess(taken)) return taken.success

				unread = taken.failure

				continue
			}

			if (plate.failure.kind === "plate-in-doubt") {
				yield* Ref.set(doubt, Option.some(plate.failure))
				continue
			}

			unread = plate.failure
		}

		return yield* Option.getOrElse(yield* Ref.get(doubt), () => unread)
	}).pipe(Effect.scoped)

const readFromPrinter = <A>(
	connection: PrinterConnection,
	file: PrintFile,
	paths: ReadonlyArray<string>,
	take: Take<A>,
) =>
	Effect.gen(function* () {
		const doubt = yield* Ref.make(Option.none<SliceUnavailable>())
		const failedBecause = (reason: string) =>
			Ref.get(doubt).pipe(
				Effect.flatMap((found) =>
					Effect.fail(
						Option.getOrElse(found, () => new SliceUnavailable({ kind: "unread", reason })),
					),
				),
			)

		return yield* findPlate(connection, file, paths, doubt, take).pipe(
			Effect.retry({
				schedule: Schedule.exponential("2 seconds"),
				times: 2,
				while: (error) => error instanceof FtpFailed,
			}),
			Effect.timeout("2 minutes"),
			Effect.catchTags({
				FtpFailed: ({ cause }) => failedBecause(`FTP failed: ${String(cause)}`),
				TimeoutError: () => failedBecause("reading the file over FTP timed out"),
			}),
		)
	})

const notNamed = new SliceUnavailable({
	kind: "unread",
	reason: "the printer did not name a file that can be read over FTP",
})

export const bambuFilesLive = (connection: PrinterConnection) =>
	Layer.succeed(PrinterFiles, {
		slicedFilaments: (file) => {
			const paths = printFilePaths(file)

			return paths.length === 0
				? Effect.fail(notNamed)
				: readFromPrinter(connection, file, paths, takeFilaments)
		},
		slicedLayers: (file) => {
			const paths = printFilePaths(file)

			return paths.length === 0
				? Effect.fail(notNamed)
				: readFromPrinter(connection, file, paths, takeLayers(file))
		},
	})
