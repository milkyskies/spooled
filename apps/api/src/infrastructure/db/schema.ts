import { type SQL, sql } from "drizzle-orm"
import {
	type AnyPgColumn,
	boolean,
	bytea,
	check,
	date,
	foreignKey,
	index,
	integer,
	jsonb,
	numeric,
	pgTable,
	primaryKey,
	real,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core"
import { ActionKind, ActionState } from "../../domain/models/action"
import { AgentWriteSubjectKind } from "../../domain/models/agent-write"
import { AlertState } from "../../domain/models/alert"
import { BedType } from "../../domain/models/bed"
import { DesignStatus } from "../../domain/models/design"
import { PictureType } from "../../domain/models/design-picture"
import { ExpenseCategory } from "../../domain/models/expense"
import { Retry } from "../../domain/models/failure"
import { FailureSource } from "../../domain/models/failure-record"
import { materialPattern, studioIdPattern } from "../../domain/models/filament"
import { FilamentLimitsBasis, maxFlowLimitMm3PerS } from "../../domain/models/filament-limits"
import { recipeRanges } from "../../domain/models/filament-recipe"
import {
	bedTemperatureRangeC,
	nozzleTemperatureRangeC,
} from "../../domain/models/filament-settings"
import { FittedAssignment } from "../../domain/models/fitted"
import { NozzlePosition } from "../../domain/models/fitted-position"
import { ListingStatus } from "../../domain/models/listing"
import type { ShopText } from "../../domain/models/listing-content"
import { ListingImageKind } from "../../domain/models/listing-image"
import { NozzleDiameterMm, NozzleFits, NozzleFlow } from "../../domain/models/nozzle"
import { FeeSource, OrderStatus, ShipmentMethod } from "../../domain/models/order"
import { ItemKind } from "../../domain/models/packaging"
import { PlateClearanceState } from "../../domain/models/plate-clearance"
import type { Measurement } from "../../domain/models/plate-version"
import { Verdict } from "../../domain/models/plate-version"
import { FeeAppliesTo, PlatformKey } from "../../domain/models/platform"
import { ShopRuleKey } from "../../domain/models/platform-rules"
import { PrintEventKind } from "../../domain/models/print-event"
import {
	GramsEstimate,
	PrintOutcome,
	PrintPurpose,
	PrintSource,
} from "../../domain/models/print-job"
import type {
	PrintJobFieldChange,
	PrintJobNotice,
	PrintStockChange,
	SpoolWeightChange,
} from "../../domain/models/print-job-edit"
import { QuestionAnswer } from "../../domain/models/print-question"
import { ReportedPrintState } from "../../domain/models/print-report"
import { SlotAssignment } from "../../domain/models/printer-slot"
import { ProductStatus } from "../../domain/models/product"
import { QueueStatus } from "../../domain/models/queue-entry"
import { CloudFileFailure } from "../../domain/models/run-file"
import { ShoppingItemState } from "../../domain/models/shopping-item"
import { SpoolStatus } from "../../domain/models/spool"
import { SpoolChangeKind } from "../../domain/models/spool-change"
import { StockReason } from "../../domain/models/stock"
import { maxTaskText, TaskWho } from "../../domain/models/task"
import { UpkeepOwnerKind } from "../../domain/models/upkeep"
import { WorkshopItemKind, WorkshopItemLevel } from "../../domain/models/workshop-item"

// Check constraints cannot take bound parameters, so the domain's own literals are inlined.
const isOneOf = (column: AnyPgColumn, values: ReadonlyArray<string>): SQL =>
	sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`

const isOneNumberOf = (column: AnyPgColumn, values: ReadonlyArray<number>): SQL =>
	sql`${column} in (${sql.raw(values.join(", "))})`

const matches = (column: AnyPgColumn, pattern: RegExp): SQL =>
	sql`${column} ~ ${sql.raw(`'${pattern.source}'`)}`

const isWithin = (column: AnyPgColumn, range: { minimum: number; maximum: number }): SQL =>
	sql`${column} between ${sql.raw(`${range.minimum} and ${range.maximum}`)}`

const nozzleDiameter = (name: string) => numeric(name, { precision: 2, scale: 1, mode: "number" })

const grams = (name: string) => numeric(name, { precision: 10, scale: 2, mode: "number" })

const timestamps = () => ({
	createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
})

export const apiKeyTable = pgTable("api_key", {
	id: uuid("id").primaryKey(),
	name: text("name").notNull().unique(),
	keyHash: text("key_hash").notNull().unique(),
	revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
	lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" }),
	...timestamps(),
})

export const designTable = pgTable(
	"design",
	{
		id: uuid("id").primaryKey(),
		slug: text("slug").notNull().unique(),
		name: text("name").notNull(),
		status: text("status").notNull(),
		notes: text("notes"),
		...timestamps(),
	},
	(table) => [check("design_status_check", isOneOf(table.status, DesignStatus.literals))],
)

// An old slug keeps finding its design, because the fab repository and the assistants still send it after a rename. A slug that a design holds now never stands here.
export const designSlugAliasTable = pgTable("design_slug_alias", {
	slug: text("slug").primaryKey(),
	designId: uuid("design_id")
		.notNull()
		.references(() => designTable.id, { onDelete: "cascade" }),
	...timestamps(),
})

// A table of its own keeps the bytes out of every read of the designs.
export const designPictureTable = pgTable(
	"design_picture",
	{
		designId: uuid("design_id")
			.primaryKey()
			.references(() => designTable.id, { onDelete: "cascade" }),
		contentType: text("content_type").notNull(),
		bytes: bytea("bytes").notNull(),
		...timestamps(),
	},
	(table) => [
		check("design_picture_content_type_check", isOneOf(table.contentType, PictureType.literals)),
	],
)

// A design holds many renders, and the bytes stay out of every read of the designs.
export const designRenderTable = pgTable(
	"design_render",
	{
		id: uuid("id").primaryKey(),
		designId: uuid("design_id")
			.notNull()
			.references(() => designTable.id, { onDelete: "cascade" }),
		caption: text("caption"),
		contentType: text("content_type").notNull(),
		bytes: bytea("bytes").notNull(),
		byteCount: integer("byte_count").notNull(),
		...timestamps(),
	},
	(table) => [
		index("design_render_design_id_created_at_idx").on(table.designId, table.createdAt),
		check("design_render_content_type_check", isOneOf(table.contentType, PictureType.literals)),
	],
)

// One copy for each distinct slice, found again by its fingerprint.
export const slicedFileTable = pgTable("sliced_file", {
	id: uuid("id").primaryKey(),
	fingerprint: text("fingerprint").notNull().unique(),
	// The fingerprint of the model meshes inside the file. Null when the file holds no readable model.
	modelHash: text("model_hash"),
	filename: text("filename").notNull(),
	sizeBytes: integer("size_bytes").notNull(),
	bytes: bytea("bytes").notNull(),
	...timestamps(),
})

// Every time a plate was given a slice, so a print can find the slice its plate had when it started.
export const plateSlicedFileTable = pgTable(
	"plate_sliced_file",
	{
		plateId: uuid("plate_id")
			.notNull()
			.references(() => plateTable.id, { onDelete: "cascade" }),
		slicedFileId: uuid("sliced_file_id")
			.notNull()
			.references(() => slicedFileTable.id),
		plateVersionId: uuid("plate_version_id")
			.notNull()
			.references(() => plateVersionTable.id, { onDelete: "cascade" }),
		storedAt: timestamp("stored_at", { withTimezone: true, mode: "date" }).notNull(),
	},
	(table) => [index("plate_sliced_file_plate_id_stored_at_idx").on(table.plateId, table.storedAt)],
)

export const designSizeTable = pgTable(
	"design_size",
	{
		designId: uuid("design_id")
			.notNull()
			.references(() => designTable.id, { onDelete: "cascade" }),
		key: text("key").notNull(),
		value: numeric("value", { precision: 10, scale: 3, mode: "number" }).notNull(),
		unit: text("unit").notNull(),
		position: integer("position").notNull(),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.designId, table.key] }),
		check("design_size_value_check", sql`${table.value} >= 0`),
	],
)

export const taskTable = pgTable(
	"task",
	{
		id: uuid("id").primaryKey(),
		designId: uuid("design_id").references(() => designTable.id),
		text: text("text").notNull(),
		who: text("who").notNull(),
		doneAt: timestamp("done_at", { withTimezone: true, mode: "date" }),
		waitingFor: text("waiting_for"),
		position: integer("position").notNull(),
		...timestamps(),
	},
	(table) => [
		index("task_design_id_position_idx").on(table.designId, table.position),
		check("task_who_check", isOneOf(table.who, TaskWho.literals)),
		check(
			"task_text_check",
			sql`btrim(${table.text}) <> '' and char_length(${table.text}) <= ${sql.raw(String(maxTaskText))}`,
		),
		check(
			"task_waiting_for_check",
			sql`btrim(${table.waitingFor}) <> '' and char_length(${table.waitingFor}) <= ${sql.raw(String(maxTaskText))}`,
		),
	],
)

export const productTable = pgTable(
	"product",
	{
		id: uuid("id").primaryKey(),
		designId: uuid("design_id")
			.notNull()
			.references(() => designTable.id),
		sku: text("sku").notNull().unique(),
		name: text("name").notNull(),
		variant: text("variant"),
		status: text("status").notNull(),
		stockTarget: integer("stock_target"),
		...timestamps(),
	},
	(table) => [
		check("product_status_check", isOneOf(table.status, ProductStatus.literals)),
		check("product_stock_target_check", sql`${table.stockTarget} >= 0`),
	],
)

// An old SKU keeps finding its product, because a marketplace order or an assistant may still send it after a rename. A SKU that a product holds now never stands here.
export const productSkuAliasTable = pgTable("product_sku_alias", {
	sku: text("sku").primaryKey(),
	productId: uuid("product_id")
		.notNull()
		.references(() => productTable.id, { onDelete: "cascade" }),
	...timestamps(),
})

export const filamentTable = pgTable(
	"filament",
	{
		id: uuid("id").primaryKey(),
		key: text("key").notNull().unique(),
		productLine: text("product_line").notNull(),
		studioId: text("studio_id").unique(),
		name: text("name").notNull(),
		brand: text("brand").notNull(),
		material: text("material").notNull(),
		colourHex: text("colour_hex"),
		diameterMm: numeric("diameter_mm", { mode: "number" }).notNull().default(1.75),
		speckleColourHex: text("speckle_colour_hex"),
		notes: text("notes"),
		...timestamps(),
	},
	(table) => [
		check("filament_material_check", matches(table.material, materialPattern)),
		check("filament_studio_id_check", matches(table.studioId, studioIdPattern)),
	],
)

export const filamentNozzleSettingTable = pgTable(
	"filament_nozzle_setting",
	{
		filamentId: uuid("filament_id")
			.notNull()
			.references(() => filamentTable.id, { onDelete: "cascade" }),
		diameterMm: nozzleDiameter("diameter_mm").notNull(),
		slicerPreset: text("slicer_preset").notNull(),
		nozzleTemperatureC: integer("nozzle_temperature_c"),
		flowRatio: numeric("flow_ratio", { mode: "number" }),
		fanMinSpeedPercent: integer("fan_min_speed_percent"),
		fanMaxSpeedPercent: integer("fan_max_speed_percent"),
		overhangFanSpeedPercent: integer("overhang_fan_speed_percent"),
		noFanFirstLayers: integer("no_fan_first_layers"),
		retractionLengthMm: numeric("retraction_length_mm", { mode: "number" }),
		retractionSpeedMmPerS: numeric("retraction_speed_mm_per_s", { mode: "number" }),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.filamentId, table.diameterMm] }),
		check(
			"filament_nozzle_setting_flow_ratio_check",
			isWithin(table.flowRatio, recipeRanges.flowRatio),
		),
		check(
			"filament_nozzle_setting_fan_min_check",
			isWithin(table.fanMinSpeedPercent, recipeRanges.fanSpeedPercent),
		),
		check(
			"filament_nozzle_setting_fan_max_check",
			isWithin(table.fanMaxSpeedPercent, recipeRanges.fanSpeedPercent),
		),
		check(
			"filament_nozzle_setting_overhang_fan_check",
			isWithin(table.overhangFanSpeedPercent, recipeRanges.fanSpeedPercent),
		),
		check(
			"filament_nozzle_setting_no_fan_layers_check",
			isWithin(table.noFanFirstLayers, recipeRanges.noFanFirstLayers),
		),
		check(
			"filament_nozzle_setting_retraction_length_check",
			isWithin(table.retractionLengthMm, recipeRanges.retractionLengthMm),
		),
		check(
			"filament_nozzle_setting_retraction_speed_check",
			isWithin(table.retractionSpeedMmPerS, recipeRanges.retractionSpeedMmPerS),
		),
		check(
			"filament_nozzle_setting_diameter_check",
			isOneNumberOf(table.diameterMm, NozzleDiameterMm.literals),
		),
		check(
			"filament_nozzle_setting_temperature_check",
			isWithin(table.nozzleTemperatureC, nozzleTemperatureRangeC),
		),
	],
)

export const filamentBedSettingTable = pgTable(
	"filament_bed_setting",
	{
		filamentId: uuid("filament_id")
			.notNull()
			.references(() => filamentTable.id, { onDelete: "cascade" }),
		bedType: text("bed_type").notNull(),
		usable: boolean("usable").notNull(),
		bedTemperatureC: integer("bed_temperature_c"),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.filamentId, table.bedType] }),
		check("filament_bed_setting_bed_type_check", isOneOf(table.bedType, BedType.literals)),
		check(
			"filament_bed_setting_temperature_check",
			isWithin(table.bedTemperatureC, bedTemperatureRangeC),
		),
	],
)

export const filamentLimitsTable = pgTable(
	"filament_limits",
	{
		filamentId: uuid("filament_id")
			.primaryKey()
			.references(() => filamentTable.id, { onDelete: "cascade" }),
		nozzleMinC: integer("nozzle_min_c").notNull(),
		nozzleMaxC: integer("nozzle_max_c").notNull(),
		bedMinC: integer("bed_min_c").notNull(),
		bedMaxC: integer("bed_max_c").notNull(),
		maxFlowMm3PerS: numeric("max_flow_mm3_per_s", { mode: "number" }),
		basis: text("basis").notNull(),
		source: text("source").notNull(),
		...timestamps(),
	},
	(table) => [
		check("filament_limits_nozzle_min_check", isWithin(table.nozzleMinC, nozzleTemperatureRangeC)),
		check("filament_limits_nozzle_max_check", isWithin(table.nozzleMaxC, nozzleTemperatureRangeC)),
		check("filament_limits_nozzle_order_check", sql`${table.nozzleMinC} <= ${table.nozzleMaxC}`),
		check("filament_limits_bed_min_check", isWithin(table.bedMinC, bedTemperatureRangeC)),
		check("filament_limits_bed_max_check", isWithin(table.bedMaxC, bedTemperatureRangeC)),
		check("filament_limits_bed_order_check", sql`${table.bedMinC} <= ${table.bedMaxC}`),
		check(
			"filament_limits_max_flow_check",
			sql`${table.maxFlowMm3PerS} > 0 and ${table.maxFlowMm3PerS} <= ${sql.raw(String(maxFlowLimitMm3PerS))}`,
		),
		check("filament_limits_basis_check", isOneOf(table.basis, FilamentLimitsBasis.literals)),
		check("filament_limits_source_check", sql`btrim(${table.source}) <> ''`),
	],
)

export const spoolTable = pgTable(
	"spool",
	{
		id: uuid("id").primaryKey(),
		filamentId: uuid("filament_id")
			.notNull()
			.references(() => filamentTable.id),
		shop: text("shop").notNull(),
		purchasedOn: date("purchased_on", { mode: "string" }).notNull(),
		priceYen: integer("price_yen").notNull(),
		netGrams: grams("net_grams").notNull(),
		remainingGrams: grams("remaining_grams").notNull(),
		status: text("status").notNull(),
		notes: text("notes"),
		lastDriedOn: date("last_dried_on", { mode: "string" }),
		...timestamps(),
	},
	(table) => [check("spool_status_check", isOneOf(table.status, SpoolStatus.literals))],
)

export const plateTable = pgTable(
	"plate",
	{
		id: uuid("id").primaryKey(),
		designId: uuid("design_id")
			.notNull()
			.references(() => designTable.id),
		name: text("name").notNull(),
		minutes: integer("minutes"),
		notes: text("notes"),
		nozzleDiameterMm: nozzleDiameter("nozzle_diameter_mm"),
		bedType: text("bed_type"),
		// Nothing reads this since plate_output.joined_at replaced it, and a migration only adds.
		outputsChangedAt: timestamp("outputs_changed_at", { withTimezone: true, mode: "date" }),
		sliceCurrent: boolean("slice_current"),
		sliceChanged: text("slice_changed").array(),
		sliceCheckedAt: timestamp("slice_checked_at", { withTimezone: true, mode: "date" }),
		...timestamps(),
	},
	(table) => [
		unique().on(table.designId, table.name),
		// A report is stored whole or not at all, and only a current slice has nothing changed.
		check(
			"plate_slice_check",
			sql`num_nulls(${table.sliceCurrent}, ${table.sliceChanged}, ${table.sliceCheckedAt}) in (0, 3) and ${table.sliceCurrent} = (cardinality(${table.sliceChanged}) = 0)`,
		),
		check(
			"plate_nozzle_diameter_check",
			isOneNumberOf(table.nozzleDiameterMm, NozzleDiameterMm.literals),
		),
		check("plate_bed_type_check", isOneOf(table.bedType, BedType.literals)),
	],
)

// A version begins when a slice upload holds a model other than the newest version's.
export const plateVersionTable = pgTable(
	"plate_version",
	{
		id: uuid("id").primaryKey(),
		plateId: uuid("plate_id")
			.notNull()
			.references(() => plateTable.id, { onDelete: "cascade" }),
		number: integer("number").notNull(),
		modelHash: text("model_hash"),
		commit: text("commit"),
		uncommitted: boolean("uncommitted").notNull().default(false),
		changed: text("changed"),
		verdict: text("verdict").notNull().default("untested"),
		verdictReason: text("verdict_reason"),
		measurements: jsonb("measurements")
			.$type<ReadonlyArray<typeof Measurement.Encoded>>()
			.notNull()
			.default(sql`'[]'`),
		...timestamps(),
	},
	(table) => [
		unique().on(table.plateId, table.number),
		check("plate_version_number_check", sql`${table.number} > 0`),
		check("plate_version_verdict_check", isOneOf(table.verdict, Verdict.literals)),
	],
)

// A print joins one version, so the print is the key.
export const plateVersionPrintTable = pgTable(
	"plate_version_print",
	{
		printJobId: uuid("print_job_id")
			.primaryKey()
			.references(() => printJobTable.id, { onDelete: "cascade" }),
		plateVersionId: uuid("plate_version_id")
			.notNull()
			.references(() => plateVersionTable.id, { onDelete: "cascade" }),
		...timestamps(),
	},
	(table) => [index("plate_version_print_version_idx").on(table.plateVersionId)],
)

// A table of its own keeps the bytes out of every read of the versions.
export const plateVersionPictureTable = pgTable(
	"plate_version_picture",
	{
		plateVersionId: uuid("plate_version_id")
			.primaryKey()
			.references(() => plateVersionTable.id, { onDelete: "cascade" }),
		contentType: text("content_type").notNull(),
		bytes: bytea("bytes").notNull(),
		...timestamps(),
	},
	(table) => [
		check(
			"plate_version_picture_content_type_check",
			isOneOf(table.contentType, PictureType.literals),
		),
	],
)

export const plateOutputTable = pgTable(
	"plate_output",
	{
		plateId: uuid("plate_id")
			.notNull()
			.references(() => plateTable.id, { onDelete: "cascade" }),
		productId: uuid("product_id")
			.notNull()
			.references(() => productTable.id),
		quantity: integer("quantity").notNull(),
		// Plates that list the product with the same way make it together. Another way makes the same product from other plates.
		way: integer("way").notNull().default(1),
		// When the plate joined the set of this product and way. Null means since the plate was created.
		joinedAt: timestamp("joined_at", { withTimezone: true, mode: "date" }),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.plateId, table.productId] }),
		check("plate_output_quantity_check", sql`${table.quantity} > 0`),
		check("plate_output_way_check", sql`${table.way} > 0`),
	],
)

export const plateFilamentTable = pgTable(
	"plate_filament",
	{
		plateId: uuid("plate_id")
			.notNull()
			.references(() => plateTable.id, { onDelete: "cascade" }),
		filamentId: uuid("filament_id")
			.notNull()
			.references(() => filamentTable.id),
		grams: grams("grams").notNull(),
		nozzleMinC: integer("nozzle_min_c"),
		nozzleMaxC: integer("nozzle_max_c"),
		bedC: integer("bed_c"),
		position: text("position"),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.plateId, table.filamentId] }),
		check("plate_filament_grams_check", sql`${table.grams} > 0`),
		check("plate_filament_position_check", isOneOf(table.position, NozzlePosition.literals)),
		// The nozzle range is stored whole or not at all, and a bed temperature only comes with it.
		check(
			"plate_filament_temperatures_check",
			sql`num_nulls(${table.nozzleMinC}, ${table.nozzleMaxC}) in (0, 2) and ${table.nozzleMinC} <= ${table.nozzleMaxC} and (${table.bedC} is null or ${table.nozzleMinC} is not null)`,
		),
	],
)

export const taskNeededBeforePlateTable = pgTable(
	"task_needed_before_plate",
	{
		taskId: uuid("task_id")
			.notNull()
			.references(() => taskTable.id, { onDelete: "cascade" }),
		plateId: uuid("plate_id")
			.notNull()
			.references(() => plateTable.id, { onDelete: "cascade" }),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.taskId, table.plateId] }),
		index("task_needed_before_plate_plate_id_idx").on(table.plateId),
	],
)

export const printJobTable = pgTable(
	"print_job",
	{
		id: uuid("id").primaryKey(),
		startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }).notNull(),
		finishedAt: timestamp("finished_at", { withTimezone: true, mode: "date" }),
		minutes: integer("minutes"),
		plate: text("plate"),
		designId: uuid("design_id").references(() => designTable.id),
		outcome: text("outcome").notNull(),
		purpose: text("purpose").notNull(),
		failureReason: text("failure_reason"),
		notes: text("notes"),
		source: text("source").notNull(),
		printerJobId: text("printer_job_id").unique(),
		needsReview: boolean("needs_review").notNull().default(false),
		// True for a print the printer reported that no start in spooled sent.
		startedOutside: boolean("started_outside").notNull().default(false),
		reviewNote: text("review_note"),
		gramsEstimate: text("grams_estimate"),
		plateId: uuid("plate_id").references(() => plateTable.id),
		slicedFileId: uuid("sliced_file_id").references(() => slicedFileTable.id),
		leftNozzleId: uuid("left_nozzle_id").references((): AnyPgColumn => nozzleTable.id),
		rightNozzleId: uuid("right_nozzle_id").references((): AnyPgColumn => nozzleTable.id),
		bedId: uuid("bed_id").references((): AnyPgColumn => bedTable.id),
		...timestamps(),
	},
	(table) => [
		check("print_job_outcome_check", isOneOf(table.outcome, PrintOutcome.literals)),
		check("print_job_purpose_check", isOneOf(table.purpose, PrintPurpose.literals)),
		check("print_job_source_check", isOneOf(table.source, PrintSource.literals)),
		check("print_job_grams_estimate_check", isOneOf(table.gramsEstimate, GramsEstimate.literals)),
	],
)

// The question asked after a print the printer reported ends. The token is in the link of the alert and is never read back through the API.
export const printQuestionTable = pgTable(
	"print_question",
	{
		printJobId: uuid("print_job_id")
			.primaryKey()
			.references(() => printJobTable.id, { onDelete: "cascade" }),
		token: text("token").notNull().unique(),
		askedAt: timestamp("asked_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
		answer: text("answer"),
		answeredAt: timestamp("answered_at", { withTimezone: true, mode: "date" }),
		answeredBy: text("answered_by"),
	},
	(table) => [
		check("print_question_answer_check", isOneOf(table.answer, QuestionAnswer.literals)),
		index("print_question_open_idx").on(table.askedAt).where(sql`${table.answeredAt} is null`),
	],
)

const printJobId = () =>
	uuid("print_job_id")
		.notNull()
		.references(() => printJobTable.id, { onDelete: "cascade" })

export const printJobFilamentTable = pgTable(
	"print_job_filament",
	{
		printJobId: printJobId(),
		spoolId: uuid("spool_id")
			.notNull()
			.references(() => spoolTable.id),
		grams: grams("grams").notNull(),
		...timestamps(),
	},
	(table) => [primaryKey({ columns: [table.printJobId, table.spoolId] })],
)

// A row outlives the removal of its spool from the print, because a spool stopped at full still holds grams the print took.
export const printJobSpoolChargeTable = pgTable(
	"print_job_spool_charge",
	{
		printJobId: printJobId(),
		spoolId: uuid("spool_id")
			.notNull()
			.references(() => spoolTable.id),
		takenGrams: grams("taken_grams").notNull(),
		ceilingGrams: grams("ceiling_grams").notNull(),
		...timestamps(),
	},
	(table) => [primaryKey({ columns: [table.printJobId, table.spoolId] })],
)

// Rows are only added. The spool's remaining grams are the sum of its rows, and the print reference survives the print's deletion as null.
export const spoolChangeTable = pgTable(
	"spool_change",
	{
		id: uuid("id").primaryKey(),
		spoolId: uuid("spool_id")
			.notNull()
			.references(() => spoolTable.id),
		kind: text("kind").notNull(),
		grams: grams("grams").notNull(),
		leftGrams: grams("left_grams").notNull(),
		at: timestamp("at", { withTimezone: true, mode: "date" }).notNull(),
		actor: text("actor").notNull(),
		reason: text("reason"),
		printJobId: uuid("print_job_id").references(() => printJobTable.id, { onDelete: "set null" }),
		...timestamps(),
	},
	(table) => [
		index("spool_change_spool_id_created_at_idx").on(table.spoolId, table.createdAt),
		check("spool_change_kind_check", isOneOf(table.kind, SpoolChangeKind.literals)),
		check("spool_change_left_grams_check", sql`${table.leftGrams} >= 0`),
	],
)

export const printJobOutputTable = pgTable(
	"print_job_output",
	{
		printJobId: printJobId(),
		productId: uuid("product_id")
			.notNull()
			.references(() => productTable.id),
		quantity: integer("quantity").notNull(),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.printJobId, table.productId] }),
		check("print_job_output_quantity_check", sql`${table.quantity} > 0`),
	],
)

export const printPhotoTable = pgTable(
	"print_photo",
	{
		id: uuid("id").primaryKey(),
		printJobId: printJobId(),
		contentType: text("content_type").notNull(),
		bytes: bytea("bytes").notNull(),
		byteCount: integer("byte_count").notNull(),
		...timestamps(),
	},
	(table) => [
		index("print_photo_print_job_id_created_at_idx").on(table.printJobId, table.createdAt),
		check("print_photo_content_type_check", isOneOf(table.contentType, PictureType.literals)),
	],
)

// A print written down at its start and not yet recorded as a job. It is a table of its own so that no list or total can read it.
export const runningPrintTable = pgTable("running_print", {
	firstSeenAt: timestamp("first_seen_at", { withTimezone: true, mode: "date" }).primaryKey(),
	run: jsonb("run").notNull(),
	setup: jsonb("setup").notNull(),
	startSlots: jsonb("start_slots").notNull(),
	queueStarted: boolean("queue_started").notNull().default(false),
	ended: jsonb("ended"),
	attempts: integer("attempts").notNull().default(0),
	nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true, mode: "date" }),
	lastError: text("last_error"),
	...timestamps(),
})

// The file a run started outside spooled printed, saved from the printer's cloud link while the run was on the printer. A run is named by the moment it was first seen, and the row outlives its running print.
export const runFileTable = pgTable(
	"run_file",
	{
		firstSeenAt: timestamp("first_seen_at", { withTimezone: true, mode: "date" }).primaryKey(),
		slicedFileId: uuid("sliced_file_id").references(() => slicedFileTable.id),
		// The plate version whose model the saved file holds. Null when the model is on no version.
		plateVersionId: uuid("plate_version_id").references(() => plateVersionTable.id, {
			onDelete: "set null",
		}),
		filaments: jsonb("filaments").notNull().default(sql`'[]'`),
		seconds: integer("seconds"),
		attempts: integer("attempts").notNull().default(0),
		failure: text("failure"),
		...timestamps(),
	},
	(table) => [check("run_file_failure_check", isOneOf(table.failure, CloudFileFailure.literals))],
)

// A fact about a print that already happened. It is written once, and its key lets the same fact be reported twice.
export const printEventTable = pgTable(
	"print_event",
	{
		id: uuid("id").primaryKey(),
		kind: text("kind").notNull(),
		key: text("key").notNull().unique(),
		printerJobId: text("printer_job_id"),
		printJobId: uuid("print_job_id"),
		plateName: text("plate_name"),
		occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "date" }).notNull(),
		...timestamps(),
	},
	(table) => [
		check("print_event_kind_check", isOneOf(table.kind, PrintEventKind.literals)),
		index("print_event_printer_job_id_idx").on(table.printerJobId),
		index("print_event_print_job_id_idx").on(table.printJobId),
	],
)

// Work an event leads to. The event and its actions are written together.
export const actionTable = pgTable(
	"action",
	{
		id: uuid("id").primaryKey(),
		eventId: uuid("event_id")
			.notNull()
			.references(() => printEventTable.id, { onDelete: "cascade" }),
		kind: text("kind").notNull(),
		state: text("state").notNull().default("waiting"),
		subject: text("subject").notNull(),
		attempts: integer("attempts").notNull().default(0),
		nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true, mode: "date" }),
		// A running action whose lock has passed belongs to a server that stopped.
		lockedUntil: timestamp("locked_until", { withTimezone: true, mode: "date" }),
		lastError: text("last_error"),
		result: text("result"),
		...timestamps(),
	},
	(table) => [
		check("action_kind_check", isOneOf(table.kind, ActionKind.literals)),
		check("action_state_check", isOneOf(table.state, ActionState.literals)),
		index("action_state_idx").on(table.state),
	],
)

// Something to tell the owner. A row is written with the record it is about, and the sender reads it afterwards.
export const alertTable = pgTable(
	"alert",
	{
		id: uuid("id").primaryKey(),
		key: text("key").notNull(),
		subject: jsonb("subject").notNull(),
		state: text("state").notNull(),
		delivery: jsonb("delivery").notNull(),
		dueAt: timestamp("due_at", { withTimezone: true, mode: "date" }),
		// Set once the key is free to be announced again.
		closedAt: timestamp("closed_at", { withTimezone: true, mode: "date" }),
		...timestamps(),
	},
	(table) => [
		uniqueIndex("alert_open_key_idx").on(table.key).where(sql`${table.closedAt} is null`),
		index("alert_due_at_idx").on(table.dueAt),
		index("alert_state_idx").on(table.state),
		index("alert_created_at_idx").on(table.createdAt),
		check("alert_state_check", isOneOf(table.state, AlertState.literals)),
	],
)

// A phone's web push registration. The address and keys are secrets: whoever holds them and the server's keys can send to the phone.
export const alertPhoneTable = pgTable("alert_phone", {
	id: uuid("id").primaryKey(),
	endpoint: text("endpoint").notNull().unique(),
	p256dh: text("p256dh").notNull(),
	auth: text("auth").notNull(),
	label: text("label").notNull(),
	...timestamps(),
})

// The heaters at one minute while something heats or prints. Rows older than the retention are deleted.
export const printerSampleTable = pgTable("printer_sample", {
	at: timestamp("at", { withTimezone: true, mode: "date" }).primaryKey(),
	nozzle: real("nozzle"),
	nozzleTarget: real("nozzle_target"),
	bed: real("bed"),
	bedTarget: real("bed_target"),
	chamber: real("chamber"),
})

// One row for each saved correction of a print. Rows are only added.
export const printJobEditTable = pgTable(
	"print_job_edit",
	{
		id: uuid("id").primaryKey(),
		printJobId: printJobId(),
		actor: text("actor").notNull(),
		at: timestamp("at", { withTimezone: true, mode: "date" }).notNull(),
		changes: jsonb("changes").$type<ReadonlyArray<typeof PrintJobFieldChange.Encoded>>().notNull(),
		spoolWeights: jsonb("spool_weights")
			.$type<ReadonlyArray<typeof SpoolWeightChange.Encoded>>()
			.notNull(),
		stock: jsonb("stock").$type<ReadonlyArray<typeof PrintStockChange.Encoded>>().notNull(),
		notices: jsonb("notices").$type<ReadonlyArray<typeof PrintJobNotice.Encoded>>().notNull(),
		...timestamps(),
	},
	(table) => [index("print_job_edit_print_job_id_at_idx").on(table.printJobId, table.at)],
)

export const agentWriteTable = pgTable(
	"agent_write",
	{
		id: uuid("id").primaryKey(),
		actor: text("actor").notNull(),
		tool: text("tool").notNull(),
		subjectKind: text("subject_kind"),
		subjectRef: text("subject_ref"),
		at: timestamp("at", { withTimezone: true, mode: "date" }).notNull(),
		...timestamps(),
	},
	(table) => [
		index("agent_write_actor_at_idx").on(table.actor, table.at),
		index("agent_write_subject_idx").on(table.subjectKind, table.subjectRef, table.at),
		check(
			"agent_write_subject_check",
			sql`(${table.subjectKind} is null) = (${table.subjectRef} is null)`,
		),
		check(
			"agent_write_subject_kind_check",
			isOneOf(table.subjectKind, AgentWriteSubjectKind.literals),
		),
	],
)

export const competitorSnapshotTable = pgTable(
	"competitor_snapshot",
	{
		id: uuid("id").primaryKey(),
		listingId: uuid("listing_id")
			.notNull()
			.references(() => listingTable.id),
		shopName: text("shop_name").notNull(),
		url: text("url").notNull(),
		title: text("title").notNull(),
		priceYen: integer("price_yen").notNull(),
		imageUrls: text("image_urls").array().notNull().default(sql`'{}'`),
		takenAt: timestamp("taken_at", { withTimezone: true, mode: "date" }).notNull(),
		note: text("note"),
		savedBy: text("saved_by").notNull(),
		...timestamps(),
	},
	(table) => [
		index("competitor_snapshot_listing_id_taken_at_idx").on(table.listingId, table.takenAt),
		check("competitor_snapshot_price_yen_check", sql`${table.priceYen} >= 0`),
	],
)

export const settingTable = pgTable("setting", {
	key: text("key").primaryKey(),
	value: jsonb("value").notNull(),
	...timestamps(),
})

export const platformTable = pgTable(
	"platform",
	{
		id: uuid("id").primaryKey(),
		key: text("key").notNull().unique(),
		name: text("name").notNull(),
		...timestamps(),
	},
	(table) => [check("platform_key_check", isOneOf(table.key, PlatformKey.literals))],
)

const platformId = () =>
	uuid("platform_id")
		.notNull()
		.references(() => platformTable.id)

export const platformFeeTable = pgTable(
	"platform_fee",
	{
		id: uuid("id").primaryKey(),
		platformId: platformId(),
		startsOn: date("starts_on", { mode: "string" }).notNull(),
		percentBasisPoints: integer("percent_basis_points").notNull(),
		fixedYen: integer("fixed_yen").notNull().default(0),
		appliesTo: text("applies_to").notNull(),
		...timestamps(),
	},
	(table) => [
		unique().on(table.platformId, table.startsOn),
		check("platform_fee_applies_to_check", isOneOf(table.appliesTo, FeeAppliesTo.literals)),
	],
)

export const platformRuleTable = pgTable(
	"platform_rule",
	{
		platformId: platformId(),
		rule: text("rule").notNull(),
		maximum: integer("maximum").notNull(),
		source: text("source").notNull(),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.platformId, table.rule] }),
		check("platform_rule_rule_check", isOneOf(table.rule, ShopRuleKey.literals)),
		check("platform_rule_maximum_check", sql`${table.maximum} >= 0`),
		check("platform_rule_source_check", sql`btrim(${table.source}) <> ''`),
	],
)

export const listingTable = pgTable(
	"listing",
	{
		id: uuid("id").primaryKey(),
		productId: uuid("product_id")
			.notNull()
			.references(() => productTable.id),
		platformId: platformId(),
		priceYen: integer("price_yen").notNull(),
		url: text("url"),
		status: text("status").notNull(),
		startedOn: date("started_on", { mode: "string" }),
		endedOn: date("ended_on", { mode: "string" }),
		shipWithinDays: integer("ship_within_days"),
		title: text("title"),
		description: text("description"),
		tags: text("tags").array().notNull().default(sql`'{}'`),
		category: text("category"),
		material: text("material"),
		colour: text("colour"),
		dispatchNote: text("dispatch_note"),
		shopText: jsonb("shop_text").$type<typeof ShopText.Encoded>(),
		shopTextAt: timestamp("shop_text_at", { withTimezone: true, mode: "date" }),
		...timestamps(),
	},
	(table) => [
		check("listing_status_check", isOneOf(table.status, ListingStatus.literals)),
		check("listing_ship_within_days_check", sql`${table.shipWithinDays} >= 0`),
	],
)

// The bytes are stored once for each product, however many of its listings show them.
export const listingFileTable = pgTable(
	"listing_file",
	{
		id: uuid("id").primaryKey(),
		productId: uuid("product_id")
			.notNull()
			.references(() => productTable.id),
		contentType: text("content_type").notNull(),
		bytes: bytea("bytes").notNull(),
		byteCount: integer("byte_count").notNull(),
		sha256: text("sha256").notNull(),
		...timestamps(),
	},
	(table) => [
		unique().on(table.productId, table.sha256),
		check("listing_file_content_type_check", isOneOf(table.contentType, PictureType.literals)),
	],
)

export const listingImageTable = pgTable(
	"listing_image",
	{
		id: uuid("id").primaryKey(),
		listingId: uuid("listing_id")
			.notNull()
			.references(() => listingTable.id, { onDelete: "cascade" }),
		position: integer("position").notNull(),
		job: text("job").notNull(),
		kind: text("kind").notNull(),
		note: text("note"),
		fileId: uuid("file_id").references(() => listingFileTable.id),
		...timestamps(),
	},
	(table) => [
		index("listing_image_listing_id_position_idx").on(table.listingId, table.position),
		index("listing_image_file_id_idx").on(table.fileId),
		check("listing_image_kind_check", isOneOf(table.kind, ListingImageKind.literals)),
	],
)

export const listingPriceTable = pgTable(
	"listing_price",
	{
		listingId: uuid("listing_id")
			.notNull()
			.references(() => listingTable.id),
		priceYen: integer("price_yen").notNull(),
		changedOn: date("changed_on", { mode: "string" }).notNull(),
		...timestamps(),
	},
	(table) => [primaryKey({ columns: [table.listingId, table.changedOn] })],
)

export const saleOrderTable = pgTable(
	"sale_order",
	{
		id: uuid("id").primaryKey(),
		platformId: platformId(),
		platformOrderId: text("platform_order_id").notNull(),
		orderedAt: timestamp("ordered_at", { withTimezone: true, mode: "date" }).notNull(),
		status: text("status").notNull(),
		itemsTotalYen: integer("items_total_yen").notNull(),
		shippingChargedYen: integer("shipping_charged_yen").notNull().default(0),
		feeYen: integer("fee_yen").notNull(),
		feeSource: text("fee_source").notNull(),
		shipBy: date("ship_by", { mode: "string" }),
		notes: text("notes"),
		...timestamps(),
	},
	(table) => [
		unique().on(table.platformId, table.platformOrderId),
		check("sale_order_status_check", isOneOf(table.status, OrderStatus.literals)),
		check("sale_order_fee_source_check", isOneOf(table.feeSource, FeeSource.literals)),
	],
)

export const saleOrderItemTable = pgTable(
	"sale_order_item",
	{
		orderId: uuid("order_id")
			.notNull()
			.references(() => saleOrderTable.id, { onDelete: "cascade" }),
		productId: uuid("product_id")
			.notNull()
			.references(() => productTable.id),
		listingId: uuid("listing_id").references(() => listingTable.id),
		quantity: integer("quantity").notNull(),
		unitPriceYen: integer("unit_price_yen").notNull(),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.orderId, table.productId] }),
		check("sale_order_item_quantity_check", sql`${table.quantity} > 0`),
	],
)

export const shipmentTable = pgTable(
	"shipment",
	{
		id: uuid("id").primaryKey(),
		orderId: uuid("order_id")
			.notNull()
			.references(() => saleOrderTable.id),
		method: text("method").notNull(),
		postageYen: integer("postage_yen").notNull(),
		trackingNumber: text("tracking_number"),
		shippedOn: date("shipped_on", { mode: "string" }).notNull(),
		...timestamps(),
	},
	(table) => [check("shipment_method_check", isOneOf(table.method, ShipmentMethod.literals))],
)

export const stockMovementTable = pgTable(
	"stock_movement",
	{
		id: uuid("id").primaryKey(),
		productId: uuid("product_id")
			.notNull()
			.references(() => productTable.id),
		quantity: integer("quantity").notNull(),
		reason: text("reason").notNull(),
		printJobId: uuid("print_job_id").references(() => printJobTable.id, { onDelete: "cascade" }),
		orderId: uuid("order_id").references(() => saleOrderTable.id, { onDelete: "cascade" }),
		at: timestamp("at", { withTimezone: true, mode: "date" }).notNull(),
		notes: text("notes"),
		...timestamps(),
	},
	(table) => [
		// A job moves a product again each time its purpose changes, so only orders are held to one movement.
		index().on(table.printJobId),
		// An order moves each product once per reason. Movements that name no order never collide.
		unique().on(table.orderId, table.productId, table.reason),
		check("stock_movement_quantity_check", sql`${table.quantity} <> 0`),
		check("stock_movement_reason_check", isOneOf(table.reason, StockReason.literals)),
	],
)

export const packagingItemTable = pgTable(
	"packaging_item",
	{
		id: uuid("id").primaryKey(),
		name: text("name").notNull().unique(),
		unitCostYen: integer("unit_cost_yen").notNull(),
		notes: text("notes"),
		kind: text("kind").notNull().default("packaging"),
		...timestamps(),
	},
	(table) => [check("packaging_item_kind_check", isOneOf(table.kind, ItemKind.literals))],
)

export const productPackagingTable = pgTable(
	"product_packaging",
	{
		productId: uuid("product_id")
			.notNull()
			.references(() => productTable.id),
		packagingItemId: uuid("packaging_item_id")
			.notNull()
			.references(() => packagingItemTable.id),
		quantity: integer("quantity").notNull(),
		...timestamps(),
	},
	(table) => [
		primaryKey({ columns: [table.productId, table.packagingItemId] }),
		check("product_packaging_quantity_check", sql`${table.quantity} > 0`),
	],
)

export const expenseTable = pgTable(
	"expense",
	{
		id: uuid("id").primaryKey(),
		spentOn: date("spent_on", { mode: "string" }).notNull(),
		category: text("category").notNull(),
		description: text("description").notNull(),
		vendor: text("vendor"),
		amountYen: integer("amount_yen").notNull(),
		depreciationYears: integer("depreciation_years"),
		...timestamps(),
	},
	(table) => [check("expense_category_check", isOneOf(table.category, ExpenseCategory.literals))],
)

export const workshopItemNameIndex = "workshop_item_name_unique"
export const workshopItemExpenseKey = "workshop_item_expense_id_fkey"

export const workshopItemTable = pgTable(
	"workshop_item",
	{
		id: uuid("id").primaryKey(),
		kind: text("kind").notNull(),
		name: text("name").notNull(),
		place: text("place"),
		note: text("note"),
		level: text("level"),
		expenseId: uuid("expense_id"),
		...timestamps(),
	},
	(table) => [
		uniqueIndex(workshopItemNameIndex).on(sql`lower(btrim(${table.name}))`),
		foreignKey({
			name: workshopItemExpenseKey,
			columns: [table.expenseId],
			foreignColumns: [expenseTable.id],
		}).onDelete("set null"),
		check("workshop_item_kind_check", isOneOf(table.kind, WorkshopItemKind.literals)),
		check("workshop_item_level_check", isOneOf(table.level, WorkshopItemLevel.literals)),
		check(
			"workshop_item_supply_level_check",
			sql`(${table.kind} = 'supply') = (${table.level} is not null)`,
		),
	],
)

export const shoppingItemNeededNameIndex = "shopping_item_needed_name_unique"
export const shoppingItemDesignKey = "shopping_item_design_id_fkey"

export const shoppingItemTable = pgTable(
	"shopping_item",
	{
		id: uuid("id").primaryKey(),
		name: text("name").notNull(),
		count: integer("count").notNull(),
		reason: text("reason"),
		where: text("where_to_buy"),
		link: text("link"),
		designId: uuid("design_id"),
		workshopItemId: uuid("workshop_item_id"),
		supplyLevelBefore: text("supply_level_before"),
		addedBy: text("added_by").notNull(),
		state: text("state").notNull(),
		settledAt: timestamp("settled_at", { withTimezone: true, mode: "date" }),
		expenseId: uuid("expense_id"),
		...timestamps(),
	},
	(table) => [
		uniqueIndex(shoppingItemNeededNameIndex)
			.on(sql`lower(btrim(${table.name}))`)
			.where(sql`${table.state} = 'needed'`),
		index("shopping_item_state_index").on(table.state, table.settledAt),
		foreignKey({
			name: shoppingItemDesignKey,
			columns: [table.designId],
			foreignColumns: [designTable.id],
		}).onDelete("set null"),
		foreignKey({
			name: "shopping_item_workshop_item_id_fkey",
			columns: [table.workshopItemId],
			foreignColumns: [workshopItemTable.id],
		}).onDelete("set null"),
		foreignKey({
			name: "shopping_item_expense_id_fkey",
			columns: [table.expenseId],
			foreignColumns: [expenseTable.id],
		}).onDelete("set null"),
		check("shopping_item_state_check", isOneOf(table.state, ShoppingItemState.literals)),
		check("shopping_item_count_check", sql`${table.count} > 0`),
		check(
			"shopping_item_supply_level_before_check",
			isOneOf(table.supplyLevelBefore, WorkshopItemLevel.literals),
		),
		check(
			"shopping_item_settled_check",
			sql`(${table.state} = 'needed') = (${table.settledAt} is null)`,
		),
	],
)

export const nozzleKeyConstraint = "nozzle_key_unique"
export const nozzleSerialConstraint = "nozzle_serial_unique"
export const nozzleWorkshopItemKey = "nozzle_workshop_item_id_fkey"

export const nozzleTable = pgTable(
	"nozzle",
	{
		id: uuid("id").primaryKey(),
		key: text("key").notNull(),
		name: text("name").notNull(),
		diameterMm: nozzleDiameter("diameter_mm").notNull(),
		flow: text("flow").notNull(),
		material: text("material").notNull(),
		fits: text("fits").notNull(),
		serial: text("serial"),
		workshopItemId: uuid("workshop_item_id"),
		notes: text("notes"),
		retiredAt: timestamp("retired_at", { withTimezone: true, mode: "date" }),
		...timestamps(),
	},
	(table) => [
		unique(nozzleKeyConstraint).on(table.key),
		unique(nozzleSerialConstraint).on(table.serial),
		foreignKey({
			name: nozzleWorkshopItemKey,
			columns: [table.workshopItemId],
			foreignColumns: [workshopItemTable.id],
		}).onDelete("set null"),
		check("nozzle_diameter_check", isOneNumberOf(table.diameterMm, NozzleDiameterMm.literals)),
		check("nozzle_flow_check", isOneOf(table.flow, NozzleFlow.literals)),
		check("nozzle_fits_check", isOneOf(table.fits, NozzleFits.literals)),
	],
)

export const bedKeyConstraint = "bed_key_unique"
export const bedWorkshopItemKey = "bed_workshop_item_id_fkey"

export const bedTable = pgTable(
	"bed",
	{
		id: uuid("id").primaryKey(),
		key: text("key").notNull(),
		name: text("name").notNull(),
		bedType: text("bed_type").notNull(),
		reportedId: text("reported_id"),
		workshopItemId: uuid("workshop_item_id"),
		notes: text("notes"),
		retiredAt: timestamp("retired_at", { withTimezone: true, mode: "date" }),
		...timestamps(),
	},
	(table) => [
		unique(bedKeyConstraint).on(table.key),
		foreignKey({
			name: bedWorkshopItemKey,
			columns: [table.workshopItemId],
			foreignColumns: [workshopItemTable.id],
		}).onDelete("set null"),
		check("bed_bed_type_check", isOneOf(table.bedType, BedType.literals)),
	],
)

// One nozzle is in at most one position.
export const fittedNozzleTable = pgTable(
	"fitted_nozzle",
	{
		position: text("position").primaryKey(),
		nozzleId: uuid("nozzle_id")
			.unique()
			.references(() => nozzleTable.id),
		reportedDiameterMm: numeric("reported_diameter_mm", { mode: "number" }),
		reportedType: text("reported_type"),
		reportedSerial: text("reported_serial"),
		reportedWear: numeric("reported_wear", { mode: "number" }),
		reportedAt: timestamp("reported_at", { withTimezone: true, mode: "date" }),
		assignment: text("assignment").notNull(),
		candidateNozzleIds: uuid("candidate_nozzle_ids").array().notNull().default(sql`'{}'`),
		...timestamps(),
	},
	(table) => [
		check("fitted_nozzle_position_check", isOneOf(table.position, NozzlePosition.literals)),
		check("fitted_nozzle_assignment_check", isOneOf(table.assignment, FittedAssignment.literals)),
	],
)

export const fittedBedTable = pgTable(
	"fitted_bed",
	{
		position: text("position").primaryKey(),
		bedId: uuid("bed_id").references(() => bedTable.id),
		reportedId: text("reported_id"),
		reportedAt: timestamp("reported_at", { withTimezone: true, mode: "date" }),
		assignment: text("assignment").notNull(),
		candidateBedIds: uuid("candidate_bed_ids").array().notNull().default(sql`'{}'`),
		...timestamps(),
	},
	(table) => [
		check("fitted_bed_position_check", isOneOf(table.position, ["bed"])),
		check("fitted_bed_assignment_check", isOneOf(table.assignment, FittedAssignment.literals)),
	],
)

// The preset and the temperatures are what the test was printed with, and stay when the filament's settings change.
export const filamentTestTable = pgTable(
	"filament_test",
	{
		id: uuid("id").primaryKey(),
		filamentId: uuid("filament_id")
			.notNull()
			.references(() => filamentTable.id, { onDelete: "cascade" }),
		position: text("position").notNull(),
		nozzleId: uuid("nozzle_id")
			.notNull()
			.references(() => nozzleTable.id),
		bedId: uuid("bed_id")
			.notNull()
			.references(() => bedTable.id),
		testedAt: timestamp("tested_at", { withTimezone: true, mode: "date" }).notNull(),
		passed: boolean("passed").notNull(),
		notes: text("notes"),
		printJobId: uuid("print_job_id").references(() => printJobTable.id, { onDelete: "set null" }),
		slicerPreset: text("slicer_preset").notNull(),
		nozzleTemperatureC: integer("nozzle_temperature_c"),
		bedTemperatureC: integer("bed_temperature_c"),
		...timestamps(),
	},
	(table) => [
		index("filament_test_filament_id_idx").on(table.filamentId),
		check("filament_test_position_check", isOneOf(table.position, NozzlePosition.literals)),
		check(
			"filament_test_nozzle_temperature_check",
			isWithin(table.nozzleTemperatureC, nozzleTemperatureRangeC),
		),
		check(
			"filament_test_bed_temperature_check",
			isWithin(table.bedTemperatureC, bedTemperatureRangeC),
		),
	],
)

// A spool is in at most one slot, because a stale second slot would charge a print to filament that has moved.
export const printerSlotTable = pgTable(
	"printer_slot",
	{
		slot: text("slot").primaryKey(),
		spoolId: uuid("spool_id")
			.unique()
			.references(() => spoolTable.id),
		reportedMaterial: text("reported_material"),
		reportedColourHex: text("reported_colour_hex"),
		reportedPresetId: text("reported_preset_id"),
		reportedAt: timestamp("reported_at", { withTimezone: true, mode: "date" }),
		emptySince: timestamp("empty_since", { withTimezone: true, mode: "date" }),
		assignment: text("assignment").notNull().default("manual"),
		candidateSpoolIds: uuid("candidate_spool_ids").array().notNull().default(sql`'{}'`),
		...timestamps(),
	},
	(table) => [
		check("printer_slot_assignment_check", isOneOf(table.assignment, SlotAssignment.literals)),
	],
)

export const trayProfileTable = pgTable(
	"tray_profile",
	{
		id: uuid("id").primaryKey(),
		presetId: text("preset_id"),
		material: text("material").notNull(),
		colourHex: text("colour_hex").notNull(),
		filamentId: uuid("filament_id")
			.notNull()
			.references(() => filamentTable.id),
		...timestamps(),
	},
	// A tray with no preset id is one set of values too, so two nulls count as equal.
	(table) => [unique().on(table.presetId, table.material, table.colourHex).nullsNotDistinct()],
)

export const queueEntryTable = pgTable(
	"queue_entry",
	{
		id: uuid("id").primaryKey(),
		plateId: uuid("plate_id").references(() => plateTable.id),
		label: text("label"),
		minutes: integer("minutes"),
		purpose: text("purpose").notNull(),
		orderId: uuid("order_id").references(() => saleOrderTable.id),
		dueOn: date("due_on", { mode: "string" }),
		priority: integer("priority").notNull().default(0),
		status: text("status").notNull(),
		printJobId: uuid("print_job_id").references(() => printJobTable.id, { onDelete: "set null" }),
		printAnyway: boolean("print_anyway").notNull().default(false),
		pinnedPlace: integer("pinned_place"),
		pinnedStartAt: timestamp("pinned_start_at", { withTimezone: true, mode: "date" }),
		pinnedVersionId: uuid("pinned_version_id").references(() => plateVersionTable.id, {
			onDelete: "set null",
		}),
		plateWashed: boolean("plate_washed").notNull().default(false),
		rightPlateOn: boolean("right_plate_on").notNull().default(false),
		levelingOn: boolean("leveling_on").notNull().default(false),
		firstLayerWatched: boolean("first_layer_watched").notNull().default(false),
		notes: text("notes"),
		...timestamps(),
	},
	(table) => [
		check("queue_entry_purpose_check", isOneOf(table.purpose, PrintPurpose.literals)),
		check("queue_entry_status_check", isOneOf(table.status, QueueStatus.literals)),
		check(
			"queue_entry_subject_check",
			sql`${table.plateId} is not null or ${table.label} is not null`,
		),
		check(
			"queue_entry_one_pin_check",
			sql`${table.pinnedPlace} is null or ${table.pinnedStartAt} is null`,
		),
		check("queue_entry_pinned_place_check", sql`${table.pinnedPlace} >= 1`),
	],
)

export const upkeepTaskTable = pgTable(
	"upkeep_task",
	{
		id: uuid("id").primaryKey(),
		name: text("name").notNull(),
		note: text("note"),
		ownerKind: text("owner_kind").notNull(),
		nozzleId: uuid("nozzle_id").references(() => nozzleTable.id),
		bedId: uuid("bed_id").references(() => bedTable.id),
		intervalHours: integer("interval_hours"),
		intervalSource: text("interval_source"),
		...timestamps(),
	},
	(table) => [
		check("upkeep_task_owner_kind_check", isOneOf(table.ownerKind, UpkeepOwnerKind.literals)),
		check(
			"upkeep_task_owner_check",
			sql`(${table.ownerKind} = 'printer' and ${table.nozzleId} is null and ${table.bedId} is null)
				or (${table.ownerKind} = 'nozzle' and ${table.nozzleId} is not null and ${table.bedId} is null)
				or (${table.ownerKind} = 'bed' and ${table.bedId} is not null and ${table.nozzleId} is null)`,
		),
		check(
			"upkeep_task_interval_check",
			sql`${table.intervalHours} is null or (${table.intervalHours} > 0 and ${table.intervalSource} is not null)`,
		),
	],
)

export const upkeepLogTable = pgTable("upkeep_log", {
	id: uuid("id").primaryKey(),
	taskId: uuid("task_id").references(() => upkeepTaskTable.id, { onDelete: "set null" }),
	taskName: text("task_name").notNull(),
	ownerName: text("owner_name").notNull(),
	doneAt: timestamp("done_at", { withTimezone: true, mode: "date" }).notNull(),
	minutesAtDone: integer("minutes_at_done").notNull(),
	comment: text("comment"),
	doneBy: text("done_by").notNull(),
	...timestamps(),
})

// The log of the build plate's state. The latest row is the state now. A row of the printer's own making has the sender "printer".
export const plateClearanceTable = pgTable(
	"plate_clearance",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		state: text("state").notNull(),
		clearedBy: jsonb("cleared_by"),
		sender: text("sender").notNull(),
		at: timestamp("at", { withTimezone: true, mode: "date" }).notNull(),
	},
	(table) => [
		check("plate_clearance_state_check", isOneOf(table.state, PlateClearanceState.literals)),
		index("plate_clearance_at_idx").on(table.at),
	],
)

// The last report about a print on the printer. The table holds one row at most, so the id is always 1.
export const printReportTable = pgTable(
	"print_report",
	{
		id: integer("id").primaryKey(),
		state: text("state").notNull(),
		plate: text("plate"),
		startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }),
		remainingMinutes: integer("remaining_minutes"),
		progressPercent: integer("progress_percent"),
		reportedAt: timestamp("reported_at", { withTimezone: true, mode: "date" }).notNull(),
	},
	(table) => [
		check("print_report_single_row_check", sql`${table.id} = 1`),
		check("print_report_state_check", isOneOf(table.state, ReportedPrintState.literals)),
	],
)

// Every driver command that failed, newest last. Rows are never changed.
export const failureTable = pgTable(
	"failure",
	{
		id: uuid("id").primaryKey(),
		at: timestamp("at", { withTimezone: true, mode: "date" }).notNull(),
		source: text("source").notNull(),
		context: jsonb("context").notNull(),
		kind: text("kind").notNull(),
		message: text("message").notNull(),
		retry: text("retry").notNull(),
		fix: text("fix"),
		detail: jsonb("detail"),
	},
	(table) => [
		check("failure_retry_check", isOneOf(table.retry, Retry.literals)),
		check("failure_source_check", isOneOf(table.source, FailureSource.literals)),
		index("failure_at_idx").on(table.at),
	],
)

export const CommandFamily = ["studio-job", "printer-command", "print-start"] as const

// Studio jobs, printer commands and print starts, each kept as the record the API returns, so a restart of the server keeps them.
export const commandTable = pgTable(
	"command",
	{
		id: text("id").primaryKey(),
		family: text("family").notNull(),
		open: boolean("open").notNull(),
		slot: text("slot"),
		record: jsonb("record").notNull(),
		requestedAt: timestamp("requested_at", { withTimezone: true, mode: "date" }).notNull(),
	},
	(table) => [
		check("command_family_check", isOneOf(table.family, CommandFamily)),
		// One command of each family waits at a time, even when two servers write.
		uniqueIndex("command_open_family_idx").on(table.family).where(sql`${table.open}`),
		index("command_family_requested_at_idx").on(table.family, table.requestedAt),
	],
)
