import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import {
	getPlatePicture,
	type KeptPlatePicture,
} from "../../application/use-case/get-plate-picture"
import { getPrintFile, type PrintFileLink } from "../../application/use-case/get-print-file"
import { getPrintJobSlicedFile } from "../../application/use-case/get-print-job-sliced-file"
import { getSlicedFile } from "../../application/use-case/get-sliced-file"
import { listPlateSlicedFiles } from "../../application/use-case/list-plate-sliced-files"
import { storeSlicedFile } from "../../application/use-case/store-sliced-file"
import {
	maxSlicedFileBytes,
	type SlicedFile,
	type SlicedFileId,
} from "../../domain/models/sliced-file"
import { SlicedFileTooLarge } from "../../domain/models/sliced-file-errors"
import { Api } from "./api"
import { httpFailure } from "./http-failure"
import { readPicture } from "./picture-body"

const download = (file: SlicedFile) =>
	HttpServerResponse.uint8Array(file.bytes, {
		contentType: "application/octet-stream",
		headers: {
			"content-disposition": `attachment; filename="${encodeURIComponent(file.filename)}"`,
			"cache-control": "private, no-cache",
		},
	})

// The ETag names the kept file, so the browser keeps the picture until a new slice is stored and then fetches the new one.
const platePicture = (picture: KeptPlatePicture, ifNoneMatch: string | undefined) => {
	const etag = `"${picture.fileId}-${picture.plateNumber}"`
	const headers = { etag, "cache-control": "private, no-cache" }

	if (ifNoneMatch === etag) return HttpServerResponse.empty({ status: 304, headers })

	return HttpServerResponse.uint8Array(picture.png, {
		contentType: "image/png",
		headers: { ...headers, "x-content-type-options": "nosniff" },
	})
}

export const SlicedFilesHandlersLive = HttpApiBuilder.group(Api, "slicedFiles", (handlers) =>
	handlers
		.handleRaw("putPlateSlicedFile", ({ params, query, request }) =>
			readPicture(request, maxSlicedFileBytes).pipe(
				Effect.catchTag("PictureTooLarge", ({ maxBytes }) => new SlicedFileTooLarge({ maxBytes })),
				Effect.flatMap((bytes) =>
					storeSlicedFile({
						plateId: params.id,
						...query,
						filename: query.filename ?? "plate.gcode.3mf",
						bytes,
					}),
				),
				Effect.mapError(httpFailure),
			),
		)
		.handle("listPlateSlicedFiles", ({ params }) =>
			listPlateSlicedFiles({ plateId: params.id }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getPlatePicture", ({ params, request }) =>
			getPlatePicture({ plateId: params.id }).pipe(
				Effect.map((picture) => platePicture(picture, request.headers["if-none-match"])),
				Effect.mapError(httpFailure),
			),
		)
		.handle("getSlicedFile", ({ params }) =>
			getSlicedFile(params).pipe(Effect.map(download), Effect.mapError(httpFailure)),
		)
		.handle("getPrintJobSlicedFile", ({ params }) =>
			getPrintJobSlicedFile(params).pipe(Effect.mapError(httpFailure)),
		),
)

// The name at the end of a link is ignored: the signature covers the file id alone.
export const servePrintFile = ({
	params,
	query,
}: {
	readonly params: { readonly id: SlicedFileId }
	readonly query: Omit<PrintFileLink, "id">
}) =>
	getPrintFile({ id: params.id, ...query }).pipe(Effect.map(download), Effect.mapError(httpFailure))

export const PrintFilesHandlersLive = HttpApiBuilder.group(Api, "printFiles", (handlers) =>
	handlers.handle("getPrintFile", servePrintFile).handle("getNamedPrintFile", servePrintFile),
)
