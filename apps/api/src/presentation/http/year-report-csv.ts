import { Struct } from "effect"
import { YearReport } from "../../domain/models/year-report"

// One row per field of the JSON report, under the same names. Every value is a whole number, so nothing needs quoting.
export const yearReportCsv = (report: YearReport): string =>
	[
		"field,value",
		...Struct.keys(YearReport.fields).map((field) => `${field},${report[field]}`),
		"",
	].join("\r\n")
