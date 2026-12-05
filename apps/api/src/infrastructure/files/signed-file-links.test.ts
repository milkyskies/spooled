import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { TestClock } from "effect/testing"
import { signedFileLinks } from "./signed-file-links"

const fileId = "0f3c2a1e-5b6d-4c7e-8f90-1a2b3c4d5e6f"

const links = signedFileLinks(Option.some("http://ceres:3000/"), new Uint8Array(32).fill(7))

const partsOf = (link: string) => {
	const url = new URL(link)

	return {
		slicedFileId: url.pathname.replace("/api/print-files/", "").replace(/\/[^/]*$/u, ""),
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

	it.effect.each([
		["hangers", "hangers.3mf"],
		["hook coupon plate", "hook_coupon_plate.3mf"],
		["a/b\\c?d#e", "a_b_c_d_e.3mf"],
		["pétg v1.2-final", "p_tg_v1.2-final.3mf"],
		["", "print.3mf"],
		["x".repeat(120), `${"x".repeat(100)}.3mf`],
	])("end in a file name made from the plate name %j", ([plate, name]) =>
		Effect.gen(function* () {
			const link = yield* links.sign(fileId, plate)
			const url = new URL(link)

			expect(url.pathname).toBe(`/api/print-files/${fileId}/${name}`)
			expect(yield* links.verify(partsOf(link))).toBe(true)
		}),
	)

	it.effect("end in print.3mf without a plate name", () =>
		Effect.gen(function* () {
			expect(new URL(yield* links.sign(fileId)).pathname).toBe(
				`/api/print-files/${fileId}/print.3mf`,
			)
		}),
	)
})
