import { createFileRoute, Navigate } from "@tanstack/react-router"

// The day strip now heads the Now page. Old bookmarks and phone shortcuts to /day land there.
export const Route = createFileRoute("/_layout/day")({
	component: () => <Navigate to="/" replace />,
})
