import { type SQL, sql } from "drizzle-orm"
import {
	type AnyPgColumn,
	check,
	date,
	integer,
	jsonb,
	numeric,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core"
import { DesignStatus } from "../../domain/models/design"
import { Material } from "../../domain/models/filament"
import { PrintOutcome, PrintPurpose, PrintSource } from "../../domain/models/print-job"
import { ProductStatus } from "../../domain/models/product"
import { SpoolStatus } from "../../domain/models/spool"

// Check constraints cannot take bound parameters, so the domain's own literals are inlined.
const isOneOf = (column: AnyPgColumn, values: ReadonlyArray<string>): SQL =>
	sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`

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
		...timestamps(),
	},
	(table) => [check("product_status_check", isOneOf(table.status, ProductStatus.literals))],
)

export const filamentTable = pgTable(
	"filament",
	{
		id: uuid("id").primaryKey(),
		key: text("key").notNull().unique(),
		name: text("name").notNull(),
		brand: text("brand").notNull(),
		material: text("material").notNull(),
		colourHex: text("colour_hex"),
		diameterMm: numeric("diameter_mm", { mode: "number" }).notNull().default(1.75),
		...timestamps(),
	},
	(table) => [check("filament_material_check", isOneOf(table.material, Material.literals))],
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
		...timestamps(),
	},
	(table) => [check("spool_status_check", isOneOf(table.status, SpoolStatus.literals))],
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
		...timestamps(),
	},
	(table) => [
		check("print_job_outcome_check", isOneOf(table.outcome, PrintOutcome.literals)),
		check("print_job_purpose_check", isOneOf(table.purpose, PrintPurpose.literals)),
		check("print_job_source_check", isOneOf(table.source, PrintSource.literals)),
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

export const settingTable = pgTable("setting", {
	key: text("key").primaryKey(),
	value: jsonb("value").notNull(),
	...timestamps(),
})
