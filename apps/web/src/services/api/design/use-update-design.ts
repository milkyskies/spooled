import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { Design, type DesignStatus } from "@/models/design"
import { designsUpdateDesign } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { designKeys } from "./design-keys"

interface DesignChange {
	readonly status?: DesignStatus
	readonly nextStep?: string | undefined
}

interface UpdateDesignVariables {
	readonly slug: string
	readonly change: DesignChange
}

const withChange = (
	designs: ReadonlyArray<Design> | undefined,
	slug: string,
	change: DesignChange,
) =>
	designs?.map((design) => (design.slug === slug ? new Design({ ...design, ...change }) : design))

const toBody = (change: DesignChange) => ({
	...(change.status && { status: change.status }),
	...("nextStep" in change && { nextStep: change.nextStep ?? null }),
})

export const useUpdateDesign = createOptimisticMutationHook<
	void,
	UpdateDesignVariables,
	unknown,
	ReadonlyArray<Design> | undefined
>({
	mutationFn: async (variables) => {
		const response = await designsUpdateDesign(variables.slug, toBody(variables.change))

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateDesign", response.status, response.data)
		}
	},
	optimistic: {
		cancelQueries: [designKeys.list()],
		getCacheData: (client) => client.getQueryData<ReadonlyArray<Design>>(designKeys.list()),
		updateCache: (client, variables, current) => {
			client.setQueryData<ReadonlyArray<Design>>(designKeys.list(), (designs) =>
				withChange(designs, variables.slug, variables.change),
			)

			return current
		},
		// Only the failed field goes back, so the other field changed in the meantime keeps its new value.
		rollbackCache: (client, saved, variables) => {
			const before = saved?.find((design) => design.slug === variables.slug)

			if (!before) return

			client.setQueryData<ReadonlyArray<Design>>(designKeys.list(), (designs) =>
				withChange(designs, variables.slug, {
					...(variables.change.status && { status: before.status }),
					...("nextStep" in variables.change && { nextStep: before.nextStep }),
				}),
			)
		},
	},
	invalidateKeys: () => [designKeys.list()],
})
