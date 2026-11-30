import { Data } from "effect"
import type { ListedPlate } from "@/services/api/_generated/spooled"

type ReadinessDto = ListedPlate["readiness"]

export type CheckKind = ReadinessDto["checks"][number]["kind"]

export type CheckState = ReadinessDto["checks"][number]["state"]

export interface ReadinessCheck {
	readonly kind: CheckKind
	readonly state: CheckState
	readonly detail: string | undefined
}

export class Readiness extends Data.Class<{
	readonly ready: boolean
	readonly checks: ReadonlyArray<ReadinessCheck>
}> {
	static fromApi(dto: ReadinessDto): Readiness {
		return new Readiness({
			ready: dto.ready,
			checks: dto.checks.map((check) => ({ ...check, detail: check.detail ?? undefined })),
		})
	}
}
