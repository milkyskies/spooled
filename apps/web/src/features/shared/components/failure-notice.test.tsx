// @vitest-environment happy-dom
import { useSuspenseQuery } from "@tanstack/react-query"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FailureNotice } from "@/features/shared/components/failure-notice"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { failureOfAnswer } from "@/models/failure"
import { ApiFailure } from "@/services/api/api-failure"
import { renderWithApi } from "@/test/render-with-api"

afterEach(cleanup)

const unavailable = new ApiFailure(503, {
	kind: "DbError",
	message: "The database did not answer",
	retry: "safe",
	fix: "Check that Postgres runs on the home server",
})

const refused = new ApiFailure(409, {
	kind: "PrintJobChanged",
	message: "The print changed since it was read",
	retry: "after-fix",
	fix: "Open the print again",
})

describe("a failure on a screen", () => {
	it("shows the message and the fix, with Try again for a safe failure", async () => {
		const retry = vi.fn()
		render(<FailureNotice error={unavailable} what="The queue did not load" onRetry={retry} />)

		expect(screen.getByText("The queue did not load")).toBeDefined()
		expect(screen.getByText("The database did not answer")).toBeDefined()
		expect(screen.getByText("Check that Postgres runs on the home server")).toBeDefined()

		await userEvent.click(screen.getByRole("button", { name: "Try again" }))

		expect(retry).toHaveBeenCalledOnce()
	})

	it("offers no Try again for a failure that needs a fix first", () => {
		render(<FailureNotice error={refused} onRetry={() => {}} />)

		expect(screen.getByText("Open the print again")).toBeDefined()
		expect(screen.queryByRole("button")).toBeNull()
	})

	it("shows an answer of an unknown shape instead of a blank screen", () => {
		render(<FailureNotice error={new ApiFailure(409, failureOfAnswer(409, { _tag: "Old" }))} />)

		expect(screen.getByRole("alert").textContent).toContain(
			"spooled answered 409 in a shape this screen cannot read",
		)
	})
})

function FailingPanel(props: { error: ApiFailure }) {
	useSuspenseQuery({
		queryKey: ["failing", props.error.failure.kind],
		queryFn: () => Promise.reject(props.error),
	})

	return null
}

describe("a panel whose query fails", () => {
	it("shows the failure's message and fix in place of the panel", async () => {
		renderWithApi(
			<PanelBoundary failure="The queue did not load">
				<FailingPanel error={unavailable} />
			</PanelBoundary>,
		)

		expect(await screen.findByText("The database did not answer")).toBeDefined()
		expect(screen.getByText("The queue did not load")).toBeDefined()
		expect(screen.getByRole("button", { name: "Try again" })).toBeDefined()
	})

	it("offers no Try again when the failure is not safe to repeat", async () => {
		renderWithApi(
			<PanelBoundary>
				<FailingPanel error={refused} />
			</PanelBoundary>,
		)

		expect(await screen.findByText("The print changed since it was read")).toBeDefined()
		expect(screen.queryByRole("button")).toBeNull()
	})
})
