import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { AdjustSpoolChanges } from "../../application/use-case/adjust-spool"
import { CreateDesignInput } from "../../application/use-case/create-design"
import { CreateFilamentInput } from "../../application/use-case/create-filament"
import { CreateProductInput } from "../../application/use-case/create-product"
import { ProductCostRange } from "../../application/use-case/get-product-cost"
import { ListPrintJobsInput } from "../../application/use-case/list-print-jobs"
import { ListProductsInput } from "../../application/use-case/list-products"
import { ListSpoolsInput } from "../../application/use-case/list-spools"
import { RecordPrintJobInput } from "../../application/use-case/record-print-job"
import { RecordSpoolPurchaseInput } from "../../application/use-case/record-spool-purchase"
import { UpdateDesignChanges } from "../../application/use-case/update-design"
import { UpdateSettingsInput } from "../../application/use-case/update-settings"
import { Design } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicateDesignSlug } from "../../domain/models/duplicate-design-slug"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { Filament } from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { OutputsRequireSuccessfulJob } from "../../domain/models/outputs-require-successful-job"
import { PrintJobDetail, PrintJobId } from "../../domain/models/print-job"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { Product } from "../../domain/models/product"
import { ProductCost } from "../../domain/models/product-cost"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { Settings } from "../../domain/models/settings"
import { ListedSpool, Spool, SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { Sku, Slug } from "../../domain/models/values"

const DesignsGroup = HttpApiGroup.make("designs").add(
	HttpApiEndpoint.get("listDesigns", "/designs", {
		success: Schema.Array(Design),
	}),
	HttpApiEndpoint.get("getDesignBySlug", "/designs/:slug", {
		params: { slug: Slug },
		success: Design,
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createDesign", "/designs", {
		payload: CreateDesignInput,
		success: Design.pipe(HttpApiSchema.status(201)),
		error: DuplicateDesignSlug.pipe(HttpApiSchema.status(409)),
	}),
	HttpApiEndpoint.patch("updateDesign", "/designs/:slug", {
		params: { slug: Slug },
		payload: UpdateDesignChanges,
		success: Design,
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const ProductsGroup = HttpApiGroup.make("products").add(
	HttpApiEndpoint.get("listProducts", "/products", {
		query: ListProductsInput,
		success: Schema.Array(Product),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createProduct", "/products", {
		payload: CreateProductInput,
		success: Product.pipe(HttpApiSchema.status(201)),
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateProductSku.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.get("getProductCost", "/products/:sku/cost", {
		params: { sku: Sku },
		query: ProductCostRange,
		success: ProductCost,
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const FilamentsGroup = HttpApiGroup.make("filaments").add(
	HttpApiEndpoint.get("listFilaments", "/filaments", {
		success: Schema.Array(Filament),
	}),
	HttpApiEndpoint.post("createFilament", "/filaments", {
		payload: CreateFilamentInput,
		success: Filament.pipe(HttpApiSchema.status(201)),
		error: DuplicateFilamentKey.pipe(HttpApiSchema.status(409)),
	}),
)

const SpoolsGroup = HttpApiGroup.make("spools").add(
	HttpApiEndpoint.get("listSpools", "/spools", {
		query: ListSpoolsInput,
		success: Schema.Array(ListedSpool),
		error: FilamentNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("recordSpoolPurchase", "/spools", {
		payload: RecordSpoolPurchaseInput,
		success: Spool.pipe(HttpApiSchema.status(201)),
		error: FilamentNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.patch("adjustSpool", "/spools/:id", {
		params: { id: SpoolId },
		payload: AdjustSpoolChanges,
		success: Spool,
		error: SpoolNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const PrintJobsGroup = HttpApiGroup.make("printJobs").add(
	HttpApiEndpoint.get("listPrintJobs", "/print-jobs", {
		query: ListPrintJobsInput,
		success: Schema.Array(PrintJobDetail),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("getPrintJob", "/print-jobs/:id", {
		params: { id: PrintJobId },
		success: PrintJobDetail,
		error: PrintJobNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("recordPrintJob", "/print-jobs", {
		payload: RecordPrintJobInput,
		success: PrintJobDetail.pipe(HttpApiSchema.status(201)),
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			SpoolNotFound.pipe(HttpApiSchema.status(404)),
			OutputsRequireSuccessfulJob.pipe(HttpApiSchema.status(422)),
		],
	}),
)

const SettingsGroup = HttpApiGroup.make("settings").add(
	HttpApiEndpoint.get("getSettings", "/settings", {
		success: Settings,
	}),
	HttpApiEndpoint.patch("updateSettings", "/settings", {
		payload: UpdateSettingsInput,
		success: Settings,
	}),
)

export class Api extends HttpApi.make("api")
	.add(DesignsGroup, ProductsGroup, FilamentsGroup, SpoolsGroup, PrintJobsGroup, SettingsGroup)
	.prefix("/api") {}
