import { useMutation } from "@tanstack/react-query"
import { bedsUpdateBed, nozzlesUpdateNozzle } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { useInvalidateParts } from "./use-invalidate-parts"

export type PartKind = "nozzle" | "bed"

export type PartChange =
	| { readonly kind: "rename"; readonly name: string }
	| { readonly kind: "retire" }

interface UpdatePartVariables {
	readonly part: PartKind
	readonly key: string
	readonly change: PartChange
}

const changedFields = (change: PartChange) => {
	switch (change.kind) {
		case "rename":
			return { name: change.name }
		case "retire":
			return { retiredAt: new Date().toISOString() }
		default: {
			const _exhaustive: never = change

			return _exhaustive
		}
	}
}

const send = ({ part, key, change }: UpdatePartVariables) => {
	switch (part) {
		case "nozzle":
			return nozzlesUpdateNozzle(key, changedFields(change))
		case "bed":
			return bedsUpdateBed(key, changedFields(change))
		default: {
			const _exhaustive: never = part

			return _exhaustive
		}
	}
}

export const useUpdatePart = () => {
	const invalidate = useInvalidateParts()

	return useMutation({
		mutationFn: async (variables: UpdatePartVariables) => {
			const response = await send(variables)

			if (response.status !== 200) {
				throw new UnexpectedResponse("UpdatePart", response.status, response.data)
			}
		},
		onSettled: invalidate,
	})
}
