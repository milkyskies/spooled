import { useQuery } from "@tanstack/react-query"
import { Link, useLocation } from "@tanstack/react-router"
import { BellOff } from "lucide-react"
import { rememberedPhone, useRememberedPhone } from "@/features/alerts/remembered-phone"
import { thisPhone } from "@/features/alerts/this-phone"
import { Warning } from "@/features/shared/components/warning"
import { Button, buttonVariants } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import { getAlertOverviewQueryOptions } from "@/services/api/alert/get-alert-overview-query-options"

// Shown when the server has dropped the registration of the browser the app is open in.
export function LostPhoneNotice() {
	const rememberedId = useRememberedPhone()
	const onSettings = useLocation({
		select: (location) => location.pathname === "/settings" && location.search.section === "phone",
	})
	const overview = useQuery({
		...getAlertOverviewQueryOptions(),
		enabled: rememberedId !== undefined,
	})

	// The phone section of Settings says so itself, beside the button that allows alerts again.
	if (onSettings || !overview.data) return null

	if (thisPhone(rememberedId, overview.data.phones).kind !== "lost") return null

	return (
		<Warning icon={BellOff} title="This phone no longer receives alerts" className="mb-5">
			<li className="flex flex-wrap gap-2 pt-1">
				<Link
					to="/settings"
					search={{ section: "phone" }}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					Open Settings
				</Link>
				<Button variant="ghost" onClick={() => rememberedPhone.forget()}>
					Dismiss
				</Button>
			</li>
		</Warning>
	)
}
