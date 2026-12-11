import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "@effect/vitest"

const tests = fileURLToPath(new URL("../../linux/helper/test_window_frame.py", import.meta.url))

const python = spawnSync("python3", ["--version"]).status === 0

// linux/helper/window_frame.py places the window manager's close box, which the helper clicks to close Studio's Send print job dialog on Linux.
describe.skipIf(!python)("the Linux helper's close box", () => {
	it("clicks half the title bar in from the frame's top right corner, refuses a window with no frame, tells dialogs apart and never rests the pointer where it already is", () => {
		const result = spawnSync("python3", ["-I", tests], { encoding: "utf8" })

		expect(result.stderr).toBe("")
		expect(result.status).toBe(0)
		expect(result.stdout.trim().split("\n")).toHaveLength(4)
	})
})
