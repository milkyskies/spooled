import { describe, expect, it } from "@effect/vitest"
import { screenIsLocked } from "./ioreg-screen-session"

describe("the screen lock in ioreg's root entry", () => {
	it("reads Yes as locked and No or a missing flag as unlocked", () => {
		expect(
			screenIsLocked(
				'"IOConsoleUsers" = ({"CGSSessionScreenIsLocked"=Yes,"kCGSSessionOnConsoleKey"=Yes})',
			),
		).toBe(true)
		expect(screenIsLocked('"IOConsoleUsers" = ({"CGSSessionScreenIsLocked"=No})')).toBe(false)
		expect(screenIsLocked('"IOConsoleUsers" = ({"kCGSSessionOnConsoleKey"=Yes})')).toBe(false)
	})
})
