#!/usr/bin/env bash
# Runs the driver's own desktop on ceres: a private D-Bus session bus, Xvfb on
# :77, the AT-SPI bus, openbox and Bambu Studio (flatpak). systemd runs this as
# spooled-studio-session.service. When any one of them exits, this script
# exits, systemd stops the rest and starts all of them again together.
set -euo pipefail

display="${STUDIO_DISPLAY:-:77}"
geometry="${STUDIO_GEOMETRY:-1920x1080x24}"
flatpak_id="${STUDIO_FLATPAK_ID:-com.bambulab.BambuStudio}"
run_dir="${XDG_RUNTIME_DIR:?}/spooled-studio"
bus_path="$run_dir/bus"

export DISPLAY="$display"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$bus_path"
# Only the private bus: nothing here may reach onesc's own session bus.
unset DBUS_SYSTEM_BUS_ADDRESS WAYLAND_DISPLAY XAUTHORITY
# Services the private bus starts on demand (gvfsd) must not mount
# $XDG_RUNTIME_DIR/gvfs, which belongs to onesc's own session.
export GVFS_DISABLE_FUSE=1

log() { echo "studio-session: $*"; }

wait_for() { # seconds, description, command...
	local seconds="$1" what="$2"
	shift 2
	for ((i = 0; i < seconds * 10; i++)); do
		"$@" >/dev/null 2>&1 && return 0
		sleep 0.1
	done
	log "$what did not come up in ${seconds}s"
	exit 1
}

children=()
stop_children() {
	for ((i = ${#children[@]} - 1; i >= 0; i--)); do
		kill -TERM "${children[i]}" 2>/dev/null || true
	done
}
trap stop_children EXIT

mkdir -p "$run_dir"
rm -f "$bus_path"

/usr/bin/dbus-daemon --session --nofork --nopidfile --address="$DBUS_SESSION_BUS_ADDRESS" &
children+=($!)
wait_for 10 "D-Bus" test -S "$bus_path"
log "D-Bus on $DBUS_SESSION_BUS_ADDRESS"

/usr/bin/Xvfb "$display" -screen 0 "$geometry" -nolisten tcp -noreset &
children+=($!)
wait_for 10 "Xvfb" /usr/bin/xdotool getdisplaygeometry
log "Xvfb on $display at $geometry"

/usr/libexec/at-spi-bus-launcher --launch-immediately &
children+=($!)
wait_for 10 "AT-SPI bus" /usr/bin/dbus-send --session --print-reply --dest=org.a11y.Bus /org/a11y/bus org.a11y.Bus.GetAddress
log "AT-SPI bus up"

/usr/bin/openbox &
children+=($!)
log "openbox started"

# --no-documents-portal: the document portal of onesc's own session owns
# $XDG_RUNTIME_DIR/doc, and a second one on this bus must not start.
/usr/bin/flatpak run --no-documents-portal "$flatpak_id" &
children+=($!)
log "Bambu Studio started ($flatpak_id)"

set +e
wait -n
status=$?
log "a child exited with status $status, stopping the session"
exit 1
