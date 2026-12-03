import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { getPrintFile } from "../../application/use-case/get-print-file"
import { getPrintJobSlicedFile } from "../../application/use-case/get-print-job-sliced-file"
import { getSlicedFile } from "../../application/use-case/get-sliced-file"
import { listPlateSlicedFiles } from "../../application/use-case/list-plate-sliced-files"
import { storeSlicedFile } from "../../application/use-case/store-sliced-file"
import { maxSlicedFileBytes, type SlicedFile } from "../../domain/models/sliced-file"
import { SlicedFileTooLarge } from "../../domain/models/sliced-file-errors"
import { Api } from "./api"
import { readPicture } from "./picture-body"

const download = (file: SlicedFile) =>
	HttpServerResponse.uint8Array(file.bytes, {
		contentType: "application/octet-stream",
		headers: {
			"content-disposition": `attachment; filename="${encodeURIComponent(file.filename)}"`,
			"cache-control": "private, no-cache",
		},
	})

export const SlicedFilesHandlersLive = HttpApiBuilder.group(Api, "slicedFiles", (handlers) =>
	handlers
		.handleRaw("putPlateSlicedFile", ({ params, query, request }) =>
			readPicture(request, maxSlicedFileBytes).pipe(
				Effect.catchTag("PictureTooLarge", ({ maxBytes }) => new SlicedFileTooLarge({ maxBytes })),
				Effect.flatMap((bytes) =>
					storeSlicedFile({
						plateId: params.id,
						filename: query.filename ?? "plate.gcode.3mf",
						bytes,
					}),
				),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("listPlateSlicedFiles", ({ params }) =>
			listPlateSlicedFiles({ plateId: params.id }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getSlicedFile", ({ params }) =>
			getSlicedFile(params).pipe(
				Effect.map(download),
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getPrintJobSlicedFile", ({ params }) =>
			getPrintJobSlicedFile(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)

export const PrintFilesHandlersLive = HttpApiBuilder.group(Api, "printFiles", (handlers) =>
	handlers.handle("getPrintFile", ({ params, query }) =>
		getPrintFile({ id: params.id, ...query }).pipe(
			Effect.map(download),
			Effect.catchTag("DbError", (error) => Effect.die(error)),
		),
	),
)
