import { Writable } from "node:stream"
import { Client, FTPError } from "basic-ftp"
import { Data, Effect, Layer, Option, Redacted, Result, Schedule } from "effect"
import type { PrintFile } from "../../domain/models/finished-print"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import type { PrinterConnection } from "../config"
import { printFilePaths } from "./print-file-paths"
import { printedPlate, readSlicedPlates } from "./slice-info"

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

const findPlate = (connection: PrinterConnection, file: PrintFile, paths: ReadonlyArray<string>) =>
	Effect.gen(function* () {
		const client = yield* connect(connection)
		let reason = `no file was found at ${paths.join(" or ")}`

		for (const path of paths) {
			const archive = yield* download(client, path)

			if (Option.isNone(archive)) continue

			const plates = readSlicedPlates(archive.value)

			if (Result.isFailure(plates)) {
				reason = `${plates.failure} (${path})`
				continue
			}

			const plate = printedPlate(plates.success, file.plateIndex)

			if (Option.isSome(plate)) return plate.value.filaments

			reason = `${path} does not hold the plate that was printed`
		}

		return yield* new SliceUnavailable({ reason })
	}).pipe(Effect.scoped)

export const bambuFilesLive = (connection: PrinterConnection) =>
	Layer.succeed(PrinterFiles, {
		slicedFilaments: (file) => {
			const paths = printFilePaths(file)

			if (paths.length === 0) {
				return Effect.fail(
					new SliceUnavailable({
						reason: "the printer did not name a file that can be read over FTP",
					}),
				)
			}

			return findPlate(connection, file, paths).pipe(
				Effect.retry({
					schedule: Schedule.exponential("2 seconds"),
					times: 2,
					while: (error) => error instanceof FtpFailed,
				}),
				Effect.timeout("2 minutes"),
				Effect.catchTags({
					FtpFailed: ({ cause }) =>
						Effect.fail(new SliceUnavailable({ reason: `FTP failed: ${String(cause)}` })),
					TimeoutError: () =>
						Effect.fail(new SliceUnavailable({ reason: "reading the file over FTP timed out" })),
				}),
			)
		},
	})
