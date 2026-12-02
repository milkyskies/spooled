import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const publicDirectory = new URL("../../../public/", import.meta.url)

interface Manifest {
	display: string
	start_url: string
	scope: string
	icons: ReadonlyArray<{ src: string; sizes: string; purpose: string }>
}

const manifest: Manifest = JSON.parse(
	readFileSync(new URL("manifest.webmanifest", publicDirectory), "utf8"),
)

describe("the web app manifest", () => {
	it("points every icon at a file that exists", () => {
		for (const icon of manifest.icons) {
			expect(existsSync(new URL(icon.src.slice(1), publicDirectory))).toBe(true)
		}
	})
})
