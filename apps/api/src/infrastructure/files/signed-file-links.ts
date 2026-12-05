import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { DateTime, Duration, Effect, Layer, Option } from "effect"
import { FileLinks } from "../../domain/services/file-links"
import { SpooledUrlConfig } from "../config"

// Long enough for Studio to download a large file over the home network, short enough that a link seen in a log is soon useless.
const linkLife = Duration.minutes(10)

const signatureOf = (key: Uint8Array, subject: string, expires: number) =>
	createHmac("sha256", key).update(`${subject}\n${expires}`).digest("hex")

const sameText = (a: string, b: string) =>
	a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

// A preset bundle's subject starts with a word no sliced file id has, so a link for one can never open the other.
const presetSubject = (bundleId: string) => `presets:${bundleId}`

// Studio names the project after the file it downloads, and the printer reports that name, so the link ends in the plate's name. The server ignores it.
const fileNameOf = (plateName: string) => {
	const safe = plateName.replace(/[^\w.-]/gu, "_").slice(0, 100)

	return `${safe.length === 0 ? "print" : safe}.3mf`
}

export const signedFileLinks = (baseUrl: Option.Option<string>, key: Uint8Array) => {
	const signedQuery = (subject: string) =>
		Effect.gen(function* () {
			const now = yield* DateTime.now
			const expires = DateTime.toEpochMillis(DateTime.addDuration(now, linkLife))

			return `expires=${expires}&signature=${signatureOf(key, subject, expires)}`
		})
	const base = Option.getOrElse(baseUrl, () => "").replace(/\/+$/u, "")
	const check = (subject: string, expires: number, signature: string) =>
		DateTime.now.pipe(
			Effect.map(
				(now) =>
					expires > DateTime.toEpochMillis(now) &&
					sameText(signature, signatureOf(key, subject, expires)),
			),
		)

	return FileLinks.of({
		setUp: Option.isSome(baseUrl),
		sign: (slicedFileId, plateName = "") =>
			signedQuery(slicedFileId).pipe(
				Effect.map(
					(query) =>
						`${base}/api/print-files/${encodeURIComponent(slicedFileId)}/${fileNameOf(plateName)}?${query}`,
				),
			),
		verify: ({ slicedFileId, expires, signature }) => check(slicedFileId, expires, signature),
		signPresetBundle: (bundleId) =>
			signedQuery(presetSubject(bundleId)).pipe(
				Effect.map(
					(query) =>
						`${base}/api/preset-bundles/${encodeURIComponent(bundleId)}/spooled.bbsflmt?${query}`,
				),
			),
		verifyPresetBundle: ({ bundleId, expires, signature }) =>
			check(presetSubject(bundleId), expires, signature),
	})
}

// The key is made at start and never stored, so a restart ends every link given out, which lasts minutes anyway.
export const FileLinksLive = Layer.effect(
	FileLinks,
	Effect.gen(function* () {
		const baseUrl = yield* SpooledUrlConfig

		return signedFileLinks(baseUrl, randomBytes(32))
	}),
)
