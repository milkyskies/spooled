import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { pendingCommand, pendingWords } from "@/features/now/printer-control-wording"
import {
	failedFeed,
	feedBlocked,
	feedKindFor,
	feedLabel,
	feedLine,
	feedQuestion,
	pendingFeed,
} from "@/features/now/slot-feed-wording"
import { slotTitle } from "@/features/shared/studio-wording"
import { Button } from "@/features/shared/ui/button"
import { canRetry, failureText } from "@/models/failure"
import { type FeedCommandKind, orderOf, type PrinterOrder } from "@/models/printer-command"
import type { PrinterStatus } from "@/models/printer-status"
import { type StudioSlot, studioSlots } from "@/models/studio-job"
import { failureOfError } from "@/services/api/api-failure"
import { getPrinterControlQueryOptions } from "@/services/api/printer/get-printer-control-query-options"
import { useSendPrinterCommand } from "@/services/api/printer/use-send-printer-command"

type Asking = { readonly kind: FeedCommandKind; readonly slot: StudioSlot } | undefined

interface SlotFeedsProps {
	status: PrinterStatus
}

export function SlotFeeds(props: SlotFeedsProps) {
	// The slots must show while control loads or fails, so this never suspends.
	const { data: control } = useQuery(getPrinterControlQueryOptions())
	const send = useSendPrinterCommand()
	const [asking, setAsking] = useState<Asking>(undefined)

	const feeds = props.status.feeds
	const blocked = feedBlocked(props.status.state, control?.setUp ?? false)
	const busy = pendingCommand(control) !== undefined || send.isPending

	const go = (order: PrinterOrder) => {
		setAsking(undefined)
		send.mutate(order)
	}

	return (
		<section aria-label="Load and unload" className="flex flex-col gap-3">
			<ul className="flex flex-col gap-3">
				{studioSlots.map((slot) => {
					const kind = feedKindFor(feeds, slot)
					const pending = pendingFeed(control, slot)
					const failed = busy ? undefined : failedFeed(control, slot)
					const retry = failed === undefined ? undefined : orderOf(failed)

					return (
						<li key={slot} className="flex flex-col gap-2">
							<div className="flex items-center justify-between gap-3">
								<div className="min-w-0">
									<p className="font-medium">{slotTitle(slot)}</p>
									<p className="text-sm text-muted-foreground">{feedLine(feeds, slot)}</p>
								</div>
								<Button
									variant="outline"
									className="h-14 shrink-0 text-base"
									disabled={blocked !== undefined || busy}
									onClick={() => setAsking({ kind, slot })}
								>
									{pending === undefined ? feedLabel(kind, slot) : pendingWords(pending)}
								</Button>
							</div>
							{asking?.slot === slot && (
								<div
									role="alertdialog"
									aria-label={feedLabel(asking.kind, slot)}
									className="flex flex-col gap-2"
								>
									<p className="text-sm">{feedQuestion(asking.kind, slot)}</p>
									<div className="flex gap-2">
										<Button onClick={() => setAsking(undefined)}>Cancel</Button>
										<Button variant="outline" onClick={() => go({ kind: asking.kind, slot })}>
											{feedLabel(asking.kind, slot)}
										</Button>
									</div>
								</div>
							)}
							{failed?.error !== undefined && (
								<div role="alert" className="flex flex-col items-start gap-1 text-sm text-late">
									<p className="font-medium">{failed.error.message}</p>
									{failed.error.fix !== undefined && <p>{failed.error.fix}</p>}
									{canRetry(failed.error) && retry !== undefined && blocked === undefined && (
										<Button size="sm" variant="outline" onClick={() => go(retry)}>
											Retry
										</Button>
									)}
								</div>
							)}
						</li>
					)
				})}
			</ul>
			{blocked !== undefined && <p className="text-sm text-muted-foreground">{blocked}</p>}
			{send.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{failureText(failureOfError(send.error))}
				</p>
			)}
		</section>
	)
}
