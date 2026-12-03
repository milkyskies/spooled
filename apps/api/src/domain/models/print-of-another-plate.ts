import { Schema } from "effect"
import { PlateVersionId } from "./plate-version"
import { PrintJobId } from "./print-job-id"

export class PrintOfAnotherPlate extends Schema.TaggedError<PrintOfAnotherPlate>()(
	"PrintOfAnotherPlate",
	{ printJobId: PrintJobId, versionId: PlateVersionId },
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `The print "${this.printJobId}" was not a run of the plate that the version "${this.versionId}" belongs to, so it cannot join that version.`
	}
}
