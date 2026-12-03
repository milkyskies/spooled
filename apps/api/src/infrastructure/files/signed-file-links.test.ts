import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { TestClock } from "effect/testing"
import { signedFileLinks } from "./signed-file-links"

const fileId = "0f3c2a1e-5b6d-4c7e-8f90-1a2b3c4d5e6f"

const links = signedFileLinks(Option.some("http://ceres:3000/"), new Uint8Array(32).fill(7))

const partsOf = (link: string) => {
	const url = new URL(link)

	return {
		slicedFileId: url.pathname.replace("/api/print-files/", ""),
		expires: Number(url.searchParams.get("expires")),
		signature: url.searchParams.get("signature") ?? "",
	}
}

describe("signed links to a sliced file", () => {
	it.effect("work for ten minutes and then stop", () =>
		Effect.gen(function* () {
			const link = partsOf(yield* links.sign(fileId))

			expect(yield* links.verify(link)).toBe(true)

			yield* TestClock.adjust("9 minutes")

			expect(yield* links.verify(link)).toBe(true)

			yield* TestClock.adjust("1 minute")

			expect(yield* links.verify(link)).toBe(false)
		}),
	)

	it.effect("refuse another file, a changed time and another key", () =>
		Effect.gen(function* () {
			const link = partsOf(yield* links.sign(fileId))
			const otherKey = signedFileLinks(Option.some("http://ceres:3000"), new Uint8Array(32))

			expect(yield* links.verify({ ...link, slicedFileId: "another" })).toBe(false)
			expect(yield* links.verify({ ...link, expires: link.expires + 60_000 })).toBe(false)
			expect(yield* otherKey.verify(link)).toBe(false)
		}),
	)
})
