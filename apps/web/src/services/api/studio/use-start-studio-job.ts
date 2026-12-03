import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { type StudioJob, type StudioOrder, studioJobFromApi } from "@/models/studio-job"
import {
	studioDeleteStudioPresets,
	studioImportStudioPresets,
	studioSetStudioSlot,
} from "@/services/api/_generated/spooled"
import { studioKeys } from "./studio-keys"

// The server's refusal, in words for the owner.
export class StudioJobRefusal extends Error {
	override readonly name = "StudioJobRefusal"
}

// The server has no Studio driver to send the job through.
export class StudioNotConnected extends Error {
	override readonly name = "StudioNotConnected"
}

const call = (order: StudioOrder) => {
	switch (order.kind) {
		case "presets-import":
			return studioImportStudioPresets()
		case "presets-delete":
			return studioDeleteStudioPresets({ names: [order.name] })
		case "slot-set":
			return studioSetStudioSlot({ slot: order.slot, preset: order.preset })
		default: {
			const _exhaustive: never = order

			return _exhaustive
		}
	}
}

export const startStudioJob = async (order: StudioOrder): Promise<StudioJob> => {
	const response = await call(order)

	if (response.status === 503) throw new StudioNotConnected()

	if (response.status === 409)
		throw new StudioJobRefusal(
			response.data._tag === "StudioJobWaiting"
				? "Another Studio job is still running. Wait for it to finish."
				: response.data.reason,
		)

	return studioJobFromApi(response.data)
}

export const useStartStudioJob = createMutationHook<StudioJob, StudioOrder>({
	mutationFn: startStudioJob,
	invalidateKeys: () => [studioKeys.job(), studioKeys.connection(), studioKeys.presetSync()],
})
