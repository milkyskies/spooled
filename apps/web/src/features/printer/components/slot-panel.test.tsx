// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { SlotPanel } from "./slot-panel"

afterEach(cleanup)

describe("a slot's panel", () => {
	it("closes on Escape", async () => {
		const onClose = vi.fn()

		render(
			<SlotPanel label="A2: PLA matte white" onClose={onClose}>
				<p>Change spool</p>
			</SlotPanel>,
		)

		expect(screen.getByRole("dialog", { name: "A2: PLA matte white" })).toBeDefined()

		await userEvent.keyboard("{Escape}")

		expect(onClose).toHaveBeenCalledOnce()
	})
})
