import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { DateTime, Duration, Effect, Layer, Option } from "effect"
import { FileLinks } from "../../domain/services/file-links"
import { SpooledUrlConfig } from "../config"

// Long enough for Studio to download a large file over the home network, short enough that a link seen in a log is soon useless.
const linkLife = Duration.minutes(10)

const signatureOf = (key: Uint8Array, slicedFileId: string, expires: number) =>
	createHmac("sha256", key).update(`${slicedFileId}\n${expires}`).digest("hex")

const sameText = (a: string, b: string) =>
	a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export const signedFileLinks = (baseUrl: Option.Option<string>, key: Uint8Array) =>
	FileLinks.of({
		setUp: Option.isSome(baseUrl),
		sign: (slicedFileId) =>
			Effect.gen(function* () {
				const now = yield* DateTime.now
				const expires = DateTime.toEpochMillis(DateTime.addDuration(now, linkLife))
				const signature = signatureOf(key, slicedFileId, expires)
				const base = Option.getOrElse(baseUrl, () => "").replace(/\/+$/u, "")

				return `${base}/api/print-files/${encodeURIComponent(slicedFileId)}?expires=${expires}&signature=${signature}`
			}),
		verify: ({ slicedFileId, expires, signature }) =>
			DateTime.now.pipe(
				Effect.map(
					(now) =>
						expires > DateTime.toEpochMillis(now) &&
						sameText(signature, signatureOf(key, slicedFileId, expires)),
				),
			),
	})

// The key is made at start and never stored, so a restart ends every link given out, which lasts minutes anyway.
export const FileLinksLive = Layer.effect(
	FileLinks,
	Effect.gen(function* () {
		const baseUrl = yield* SpooledUrlConfig

		return signedFileLinks(baseUrl, randomBytes(32))
	}),
)
