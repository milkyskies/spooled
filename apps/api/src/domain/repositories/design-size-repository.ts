import { Context, type Effect } from "effect"
import type { DesignId } from "../models/design"
import type { DesignSizeRecord, DesignSizeValue } from "../models/design-size"
import type { DbError } from "./db-error"

export class DesignSizeRepository extends Context.Service<
	DesignSizeRepository,
	{
		// Ordered by design, then as the sizes were sent.
		readonly findByDesigns: (
			designIds: ReadonlyArray<DesignId>,
		) => Effect.Effect<ReadonlyArray<DesignSizeRecord>, DbError>
		// Must run inside a transaction, so two sets sent at once never mix.
		readonly replace: (
			designId: DesignId,
			sizes: ReadonlyArray<DesignSizeValue>,
		) => Effect.Effect<void, DbError>
	}
>()("DesignSizeRepository") {}
