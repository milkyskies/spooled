#!/usr/bin/env bash
# Installs the Studio driver's systemd user units on ceres. No sudo.
#   install.sh            session unit: install, enable, start
#   install.sh --driver   also the driver unit (handoff 2 onward)
# __APP__ in the units becomes the absolute path of apps/studio-driver in the
# checkout this runs from, so run it from the checkout the driver serves from.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
app="$(cd "$here/../.." && pwd)"
lib="$HOME/.local/lib/spooled-studio"
units="$HOME/.config/systemd/user"

install -d "$lib" "$units"
install -m 0755 "$here/studio-session.sh" "$here/studio-session-stop.sh" "$lib/"
sed "s|__APP__|$app|g" "$here/spooled-studio-session.service" >"$units/spooled-studio-session.service"

# Studio updates by hand only, followed by the self-check.
flatpak mask --user com.bambulab.BambuStudio 2>/dev/null || true

if [ "${1:-}" = "--driver" ]; then
	(cd "$app/linux/helper" && uv venv --allow-existing --python /usr/bin/python3 --system-site-packages .venv && uv sync --frozen)
	sed "s|__APP__|$app|g" "$here/spooled-studio-driver.service" >"$units/spooled-studio-driver.service"
fi

systemctl --user daemon-reload
systemctl --user enable --now spooled-studio-session.service
if [ "${1:-}" = "--driver" ]; then
	systemctl --user enable --now spooled-studio-driver.service
fi
