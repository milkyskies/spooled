#!/usr/bin/env bash
# ExecStopPost of spooled-studio-session.service. Flatpak puts Studio in its own
# systemd scope, so stopping the unit does not stop it. End the processes in a
# flatpak scope of this app that run on the driver's display, and only those:
# a Studio on another display and the driver itself are never touched.
set -uo pipefail
display="${STUDIO_DISPLAY:-:77}"
scope="app-flatpak-${STUDIO_FLATPAK_ID:-com.bambulab.BambuStudio}-"

on_display() {
	local pid
	for pid in $(pgrep -u "$(id -u)" .); do
		grep -q "$scope" "/proc/$pid/cgroup" 2>/dev/null || continue
		tr '\0' '\n' <"/proc/$pid/environ" 2>/dev/null | grep -qx "DISPLAY=$display" && echo "$pid"
	done
}

pids=$(on_display)
[ -z "$pids" ] && exit 0
kill -TERM $pids 2>/dev/null
for _ in $(seq 50); do
	pids=$(on_display)
	[ -z "$pids" ] && exit 0
	sleep 0.2
done
kill -KILL $pids 2>/dev/null
exit 0
