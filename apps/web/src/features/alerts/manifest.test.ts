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
	it("opens as a standalone app from the root", () => {
		expect(manifest.display).toBe("standalone")
		expect(manifest.start_url).toBe("/")
		expect(manifest.scope).toBe("/")
	})

	it("offers the icon sizes Chrome needs, plain and maskable", () => {
		const offered = manifest.icons.map((icon) => `${icon.purpose} ${icon.sizes}`)

		expect(offered).toEqual(["any 192x192", "any 512x512", "maskable 192x192", "maskable 512x512"])
	})

	it("points every icon at a file that exists", () => {
		for (const icon of manifest.icons) {
			expect(existsSync(new URL(icon.src.slice(1), publicDirectory))).toBe(true)
		}
	})
})
