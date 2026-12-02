import { Data } from "effect"
import type { ActionEncoded } from "@/services/api/_generated/spooled"

export type ActionKind = ActionEncoded["kind"]

export type ActionState = ActionEncoded["state"]

export class Action extends Data.Class<{
	readonly id: string
	readonly kind: ActionKind
	readonly state: ActionState
	readonly subject: string
	readonly attempts: number
	readonly lastError: string | undefined
	readonly updatedAt: Date
}> {
	static fromApi(dto: ActionEncoded): Action {
		return new Action({
			id: dto.id,
			kind: dto.kind,
			state: dto.state,
			subject: dto.subject,
			attempts: dto.attempts,
			lastError: dto.lastError ?? undefined,
			updatedAt: new Date(dto.updatedAt),
		})
	}
}
