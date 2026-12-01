import { useQueryClient } from "@tanstack/react-query"
import { keysChangedByParts } from "./keys-changed-by-parts"

// Waiting for the lists keeps a form busy until the change stands in them.
export const useInvalidateParts = () => {
	const queryClient = useQueryClient()

	return () =>
		Promise.all(keysChangedByParts().map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}
