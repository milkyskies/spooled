import { Duration, Effect, Layer, Redacted, Stream } from "effect"
import type { CloudFileFailure } from "../../domain/models/run-file"
import { maxSlicedFileBytes } from "../../domain/models/sliced-file"
import { CloudFileFailed, CloudFiles } from "../../domain/services/cloud-files"

const failed = (kind: CloudFileFailure) => new CloudFileFailed({ kind })

const kindOfStatus = (status: number): CloudFileFailure => {
	if (status === 401 || status === 403) return "login"
	if (status === 404 || status === 410) return "gone"

	return "http"
}

type Capped = { readonly size: number; readonly chunks: ReadonlyArray<Uint8Array> }

const joined = ({ size, chunks }: Capped) => {
	const bytes = new Uint8Array(size)
	let offset = 0

	for (const chunk of chunks) {
		bytes.set(chunk, offset)
		offset += chunk.length
	}

	return bytes
}

// A length header can be missing or wrong, so the body is counted as it arrives too.
const readCapped = (response: Response, maxBytes: number) => {
	const body = response.body

	if (body === null) return Effect.succeed(new Uint8Array())

	return Stream.fromReadableStream({ evaluate: () => body, onError: () => failed("network") }).pipe(
		Stream.runFoldEffect(
			(): Capped => ({ size: 0, chunks: [] }),
			(capped, chunk) =>
				capped.size + chunk.length > maxBytes
					? Effect.fail(failed("too-large"))
					: Effect.succeed({ size: capped.size + chunk.length, chunks: [...capped.chunks, chunk] }),
		),
		Effect.map(joined),
	)
}

// Every failure becomes a fixed kind, because the errors fetch gives can hold the signed link.
export const cloudFilesWith = ({
	maxBytes,
	timeout,
}: {
	readonly maxBytes: number
	readonly timeout: Duration.Input
}) =>
	Layer.succeed(
		CloudFiles,
		CloudFiles.of({
			fetch: (url) =>
				Effect.gen(function* () {
					const response = yield* Effect.tryPromise({
						try: (signal) => fetch(Redacted.value(url), { signal }),
						catch: () => failed("network"),
					})

					if (!response.ok) {
						yield* Effect.promise(() => response.body?.cancel() ?? Promise.resolve())

						return yield* failed(kindOfStatus(response.status))
					}

					if (Number(response.headers.get("content-length") ?? 0) > maxBytes) {
						yield* Effect.promise(() => response.body?.cancel() ?? Promise.resolve())

						return yield* failed("too-large")
					}

					return yield* readCapped(response, maxBytes)
				}).pipe(
					Effect.timeoutOrElse({ duration: timeout, orElse: () => Effect.fail(failed("timeout")) }),
				),
		}),
	)

export const CloudFilesLive = cloudFilesWith({
	maxBytes: maxSlicedFileBytes,
	timeout: Duration.seconds(60),
})
