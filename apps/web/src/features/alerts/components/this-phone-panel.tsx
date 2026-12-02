import { pushSupport } from "@/features/alerts/push-support"
import { useRememberedPhone } from "@/features/alerts/remembered-phone"
import { thisPhone } from "@/features/alerts/this-phone"
import { useAllowAlerts } from "@/features/alerts/use-allow-alerts"
import { Panel } from "@/features/shared/components/panel"
import { Button } from "@/features/shared/ui/button"
import type { AlertPhone } from "@/models/alert"
import { useSendTestAlert } from "@/services/api/alert/use-send-test-alert"

interface ThisPhonePanelProps {
	publicKey: string
	phones: ReadonlyArray<AlertPhone>
}

const refusals = {
	blocked:
		"The browser blocks notifications from spooled. Allow them in the browser's site settings, then tap again.",
	dismissed: "Nothing changed. Tap again and allow notifications.",
} as const

const unsupported = {
	insecure: "Alerts need a secure address. Open spooled at its https address.",
	unsupported: "This browser cannot receive alerts.",
} as const

export function ThisPhonePanel(props: ThisPhonePanelProps) {
	const support = pushSupport()
	const here = thisPhone(useRememberedPhone(), props.phones)
	const allow = useAllowAlerts()
	const test = useSendTestAlert()
	const registered = here.kind === "registered"
	const queued = registered && (test.isSuccess || allow.data === "allowed")

	if (support !== "supported") {
		return (
			<Panel title="Alerts on this phone">
				<p className="text-sm">{unsupported[support]}</p>
			</Panel>
		)
	}

	return (
		<Panel title="Alerts on this phone">
			{here.kind === "registered" ? (
				<>
					<p className="text-sm">This phone receives alerts.</p>
					<Button
						variant="outline"
						className="self-start"
						disabled={test.isPending}
						onClick={() => test.mutate(here.phone.id)}
					>
						Send a test alert
					</Button>
				</>
			) : (
				<>
					<p className="text-sm">
						{here.kind === "lost"
							? "This phone no longer receives alerts."
							: "This phone receives no alerts yet."}
					</p>
					<Button
						className="self-start"
						disabled={allow.isPending}
						onClick={() => allow.mutate(props.publicKey)}
					>
						Allow alerts on this phone
					</Button>
				</>
			)}
			<div role="status" className="text-sm empty:hidden">
				{(allow.data === "blocked" || allow.data === "dismissed") && (
					<p className="font-medium text-late">{refusals[allow.data]}</p>
				)}
				{allow.isError && (
					<p className="font-medium text-late wrap-anywhere">
						Alerts could not be set up: {allow.error.message}
					</p>
				)}
				{queued && <p>Test alert queued. The list shows whether it arrived.</p>}
				{registered && test.isError && (
					<p className="font-medium text-late">The test alert was not queued. Try again.</p>
				)}
			</div>
		</Panel>
	)
}
