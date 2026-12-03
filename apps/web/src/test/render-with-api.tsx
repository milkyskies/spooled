import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render } from "@testing-library/react"
import type { ReactNode } from "react"

export const renderWithApi = (ui: ReactNode) => {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	const view = render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)

	// Stands in for the next poll, so a test sees a settled job without waiting a second.
	const poll = () => act(() => client.invalidateQueries())

	return { ...view, poll }
}
