import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { DesignRender, DesignRenderFile, DesignRenderId } from "../models/design-render"
import type { DbError } from "./db-error"

export class DesignRenderRepository extends Context.Service<
	DesignRenderRepository,
	{
		// Oldest first, without the bytes.
		readonly findByDesign: (
			designId: DesignId,
		) => Effect.Effect<ReadonlyArray<DesignRender>, DbError>
		readonly findFile: (
			designId: DesignId,
			id: DesignRenderId,
		) => Effect.Effect<Option.Option<DesignRenderFile>, DbError>
		readonly add: (render: DesignRenderFile) => Effect.Effect<DesignRender, DbError>
		// False means the design had no such render.
		readonly remove: (designId: DesignId, id: DesignRenderId) => Effect.Effect<boolean, DbError>
	}
>()("DesignRenderRepository") {}
