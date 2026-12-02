import { Effect, type Option } from "effect"
import { ActionId } from "../../domain/models/action"
import { PrintEvent, PrintEventId, type PrintEventKind } from "../../domain/models/print-event"
import type { PrinterJobId } from "../../domain/models/print-job"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { ActionRepository } from "../../domain/repositories/action-repository"
import { actionsFor } from "../../domain/services/actions-for"
import { IdGenerator } from "../../domain/services/id-generator"

type Fact = {
	readonly kind: PrintEventKind
	readonly key: string
	readonly printerJobId: Option.Option<PrinterJobId>
	readonly printJobId: Option.Option<PrintJobId>
	readonly plateName: Option.Option<string>
	readonly occurredAt: Date
}

// Saves the fact and the work it leads to, or nothing when the same fact is already saved. Run it in the transaction of the change the fact reports, so both are saved or neither.
export const savePrintEvent = (fact: Fact) =>
	Effect.gen(function* () {
		const repository = yield* ActionRepository
		const ids = yield* IdGenerator
		const event = new PrintEvent({ ...fact, id: PrintEventId.make(yield* ids.nextId()) })
		const actions = yield* Effect.forEach(actionsFor(event), (action) =>
			ids.nextId().pipe(Effect.map((id) => ({ ...action, id: ActionId.make(id) }))),
		)

		return yield* repository.saveEvent(event, actions)
	})
