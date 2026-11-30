import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { DesignPicture } from "../models/design-picture"
import type { DbError } from "./db-error"

export class DesignPictureRepository extends Context.Service<
	DesignPictureRepository,
	{
		readonly find: (designId: DesignId) => Effect.Effect<Option.Option<DesignPicture>, DbError>
		// Replaces the picture the design already has.
		readonly put: (picture: DesignPicture) => Effect.Effect<void, DbError>
		// False means the design had no picture.
		readonly remove: (designId: DesignId) => Effect.Effect<boolean, DbError>
	}
>()("DesignPictureRepository") {}
