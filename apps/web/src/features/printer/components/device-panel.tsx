import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import {
	isDeviceOrder,
	notSetUp,
	pendingCommand,
	pendingWords,
} from "@/features/now/printer-control-wording"
import { Panel } from "@/features/shared/components/panel"
import { Button } from "@/features/shared/ui/button"
import { formatAge } from "@/lib/format"
import { canRetry, failureText } from "@/models/failure"
import type { SentOrder } from "@/models/printer-command"
import { failureOfError } from "@/services/api/api-failure"
import { getPrinterControlQueryOptions } from "@/services/api/printer/get-printer-control-query-options"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { useSendPrinterCommand } from "@/services/api/printer/use-send-printer-command"
import { PrinterDetails } from "./printer-details"
import { PrinterSettings } from "./printer-settings"

// Temperatures, speed and fans: what the machine is doing, apart from the print.
export function DevicePanel() {
	const { data: status } = useSuspenseQuery(getPrinterStatusQueryOptions())
	// The readings must show while control loads or fails, so this never suspends.
	const { data: control } = useQuery(getPrinterControlQueryOptions())
	const send = useSendPrinterCommand()
	const setUp = control?.setUp ?? false
	const pending = pendingCommand(control)
	const busy = pending !== undefined || send.isPending
	const command = control?.command
	const failed = command?.state === "failed" && !busy ? command : undefined
	const failedOrder = failed !== undefined && isDeviceOrder(failed.order) ? failed.order : undefined

	const go = (order: SentOrder) => send.mutate(order)

	return (
		<Panel
			title="Device"
			aside={status.updatedAt ? `report ${formatAge(status.updatedAt)}` : "no report yet"}
		>
			<div className={status.connected ? undefined : "opacity-60"}>
				<PrinterSettings
					status={status}
					disabled={!setUp || busy || status.state === "offline"}
					send={go}
				/>
			</div>
			{!setUp && <p className="text-sm text-muted-foreground">{notSetUp}</p>}
			{pending !== undefined && isDeviceOrder(pending.order) && (
				<p role="status" className="text-sm text-muted-foreground">
					{pendingWords(pending)}
				</p>
			)}
			{failed !== undefined && failedOrder !== undefined && (
				<div role="alert" className="flex flex-col items-start gap-1 text-sm text-late">
					<p className="font-medium">{failed.error?.message ?? "The command did not go through"}</p>
					{failed.error?.fix !== undefined && <p>{failed.error.fix}</p>}
					{failed.error !== undefined && canRetry(failed.error) && (
						<Button
							variant="outline"
							className="h-14 w-full text-base lg:h-9 lg:w-auto lg:self-start lg:text-sm"
							onClick={() => go(failedOrder)}
						>
							Retry
						</Button>
					)}
				</div>
			)}
			<PrinterDetails status={status} />
			{send.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{failureText(failureOfError(send.error))}
				</p>
			)}
		</Panel>
	)
}
