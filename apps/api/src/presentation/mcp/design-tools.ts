import { Effect } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { UpdateDesignInput, updateDesign } from "../../application/use-case/update-design"
import { Design } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicateDesignSlug } from "../../domain/models/duplicate-design-slug"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreateDesignTool = Tool.make("CreateDesign", {
	description:
		"Record a new printable design of the 3D print business, such as a shrimp hotel: its slug, name, status and notes. A design is the model itself. A design only the owner uses needs no product. Use CreateProduct for each sellable colour, size or bundle of it.",
	parameters: CreateDesignInput,
	success: Design,
	failure: DuplicateDesignSlug,
})

const UpdateDesignTool = Tool.make("UpdateDesign", {
	description:
		"Record a change to an existing design, found by its slug: rename it, move its status (idea, drafting, modelled, printed, selling, retired) or replace its notes. Only the fields you pass change. Its next step is its first open task, so change that with CreateTasks, UpdateTask or CompleteTask.",
	parameters: UpdateDesignInput,
	success: Design,
	failure: DesignNotFound,
})

export const DesignsToolkit = Toolkit.make(CreateDesignTool, UpdateDesignTool)

// Tool `dependencies` are per-request services that only MCP middleware can provide, so app-wide services are captured once when the handler layer is built.
export const DesignsToolHandlersLive = DesignsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<DesignRepository | IdGenerator>()

		return {
			CreateDesign: (input) =>
				createDesign(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateDesign: (input) =>
				updateDesign(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
