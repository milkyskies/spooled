import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "@effect/vitest"

const tests = fileURLToPath(new URL("../../linux/helper/test_menu_walk.py", import.meta.url))

const python = spawnSync("python3", ["--version"]).status === 0

// linux/helper/menu_walk.py opens Studio's painted File menu with the pointer. Its tests run a fake Studio that shows the menu only after a click on its title and fails on any AT-SPI action on a menu item.
describe.skipIf(!python)("the Linux helper's File menu walk", () => {
	it("clicks menu items with the pointer, never through AT-SPI, and reads the manager's rows", () => {
		const result = spawnSync("python3", ["-I", tests], { encoding: "utf8" })

		expect(result.stderr).toBe("")
		expect(result.status).toBe(0)
		expect(result.stdout.trim().split("\n")).toHaveLength(7)
	})
})
