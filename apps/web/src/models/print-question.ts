import { Data } from "effect"
import type { PrintQuestionEncoded } from "@/services/api/_generated/spooled"

export type QuestionAnswer = "good" | "failed"

export class PrintQuestion extends Data.Class<{
	readonly printJobId: string
	readonly answer: QuestionAnswer | undefined
	// The API's own text, because replacing an answer names the one it saw and a Date would round it.
	readonly answeredAtText: string | undefined
	readonly answeredAt: Date | undefined
	readonly answeredBy: string | undefined
}> {
	static fromApi(dto: PrintQuestionEncoded): PrintQuestion {
		return new PrintQuestion({
			printJobId: dto.printJobId,
			answer: dto.answer ?? undefined,
			answeredAtText: dto.answeredAt ?? undefined,
			answeredAt: dto.answeredAt === null ? undefined : new Date(dto.answeredAt),
			answeredBy: dto.answeredBy ?? undefined,
		})
	}
}
