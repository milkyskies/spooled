import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	AddDesignRenderDetails,
	addDesignRender,
} from "../../application/use-case/add-design-render"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import {
	ListDesignRendersInput,
	listDesignRenders,
} from "../../application/use-case/list-design-renders"
import { ListDesignSizesInput, listDesignSizes } from "../../application/use-case/list-design-sizes"
import {
	RemoveDesignRenderInput,
	removeDesignRender,
} from "../../application/use-case/remove-design-render"
import { SetDesignSizesInput, setDesignSizes } from "../../application/use-case/set-design-sizes"
import { UpdateDesignInput, updateDesign } from "../../application/use-case/update-design"
import { Design } from "../../domain/models/design"
import { DesignRender, maxRenderBytes } from "../../domain/models/design-render"
import { DesignSize } from "../../domain/models/design-size"
import { Failure } from "../../domain/models/failure"
import { Slug } from "../../domain/models/values"
import type { DesignRenderRepository } from "../../domain/repositories/design-render-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { DesignSizeRepository } from "../../domain/repositories/design-size-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"
import { readLocalPicture } from "./local-picture"
import { answerTool } from "./tool-failure"

const CreateDesignTool = Tool.make("CreateDesign", {
	description:
		"Record a new printable design of the 3D print business, such as a shrimp hotel: its slug, name, status and notes. A design is the model itself. A design only the owner uses needs no product. Use CreateProduct for each sellable colour, size or bundle of it.",
	parameters: CreateDesignInput,
	success: Design,
	failure: Failure,
})

const UpdateDesignTool = Tool.make("UpdateDesign", {
	description:
		"Record a change to an existing design, found by its slug: rename it with name, give it a new slug with newSlug, move its status (idea, drafting, modelled, printed, selling, retired) or replace its notes. Only the fields you pass change. A design's slug is the folder name under projects/ in the fab repository, so rename that folder to match. The old slug keeps finding the design. Its next step is its first open task that waits for nothing, so change that with CreateTasks, UpdateTask or CompleteTask.",
	parameters: UpdateDesignInput,
	success: Design,
	failure: Failure,
})

const SetDesignSizesTool = Tool.make("SetDesignSizes", {
	description:
		"Replace every named size of a design, such as widthCm 12.5 cm. A listing's title or description shows a size's number wherever it holds the key in braces, such as {widthCm}. A live listing whose text changes with a size is then out of date.",
	parameters: SetDesignSizesInput,
	success: Schema.Struct({ sizes: Schema.Array(DesignSize) }),
	failure: Failure,
})

const ListDesignSizesTool = Tool.make("ListDesignSizes", {
	description: "Read the named sizes of a design, each with its value, unit and when it was sent.",
	parameters: ListDesignSizesInput,
	success: Schema.Struct({ sizes: Schema.Array(DesignSize) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const AddDesignRenderTool = Tool.make("AddDesignRender", {
	description:
		"Add a render, a picture of the model, to a design, found by its slug. spooled reads the picture from a file on the machine it runs on, so pass that file's absolute path (a JPEG, PNG or WebP of at most 5 MiB). A caption such as Front view is optional. A design holds many renders, and the design page shows them with the images of the design's listings.",
	parameters: Schema.Struct({
		slug: Slug.annotate({ description: "The slug of the design, from ListDesigns." }),
		path: Schema.String.check(Schema.isNonEmpty()).annotate({
			description: "The absolute path of the picture file on the machine spooled runs on.",
		}),
		...AddDesignRenderDetails.fields,
	}),
	success: DesignRender,
	failure: Failure,
})

const ListDesignRendersTool = Tool.make("ListDesignRenders", {
	description:
		"Read the renders of a design, oldest first, each with its id, caption and size. Use an id with RemoveDesignRender.",
	parameters: ListDesignRendersInput,
	success: Schema.Struct({ renders: Schema.Array(DesignRender) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const RemoveDesignRenderTool = Tool.make("RemoveDesignRender", {
	description: "Remove one render from a design, found by its id from ListDesignRenders.",
	parameters: RemoveDesignRenderInput,
	success: Schema.Struct({ removed: Schema.Literal(true) }),
	failure: Failure,
})

export const DesignsToolkit = Toolkit.make(
	CreateDesignTool,
	UpdateDesignTool,
	SetDesignSizesTool,
	ListDesignSizesTool,
	AddDesignRenderTool,
	ListDesignRendersTool,
	RemoveDesignRenderTool,
)

// Tool `dependencies` are per-request services that only MCP middleware can provide, so app-wide services are captured once when the handler layer is built.
export const DesignsToolHandlersLive = DesignsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			DesignRepository | DesignSizeRepository | DesignRenderRepository | Transactor | IdGenerator
		>()

		return {
			CreateDesign: (input) => createDesign(input).pipe(answerTool(services)),
			UpdateDesign: (input) => updateDesign(input).pipe(answerTool(services)),
			SetDesignSizes: (input) =>
				setDesignSizes(input).pipe(
					Effect.map((sizes) => ({ sizes })),
					answerTool(services),
				),
			ListDesignSizes: (input) =>
				listDesignSizes(input).pipe(
					Effect.map((sizes) => ({ sizes })),
					answerTool(services),
				),
			AddDesignRender: (input) =>
				readLocalPicture(input.path, maxRenderBytes).pipe(
					Effect.flatMap((bytes) =>
						addDesignRender({ slug: input.slug, caption: input.caption, bytes }),
					),
					answerTool(services),
				),
			ListDesignRenders: (input) =>
				listDesignRenders(input).pipe(
					Effect.map((renders) => ({ renders })),
					answerTool(services),
				),
			RemoveDesignRender: (input) =>
				removeDesignRender(input).pipe(Effect.as({ removed: true as const }), answerTool(services)),
		}
	}),
)
