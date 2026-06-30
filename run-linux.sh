#!/usr/bin/env bash
# Launch helper for Linux.
#
# IMPORTANT: This app's whole purpose (invisible to screen share) does NOT work
# on Linux at all — setContentProtection is a no-op here. Use macOS/Windows for
# real use. This script is only for local testing/development.
#
# On Linux, the ONLY session where everything works (hotkeys, always-on-top,
# screenshot capture) is an X11/Xorg session. Native Wayland breaks at least one
# of them no matter how you launch.
cd "$(dirname "$0")" || exit 1

COMMON=(--no-sandbox)

if [ "${XDG_SESSION_TYPE:-}" = "wayland" ]; then
  echo "============================================================"
  echo " WARNING: You are on a WAYLAND session."
  echo " Screenshot capture will FAIL (PipeWire ScreenCast portal),"
  echo " and global hotkeys / always-on-top are unreliable."
  echo ""
  echo " FIX: Log out, and at the login screen click the gear (⚙)"
  echo "      and choose 'Ubuntu on Xorg', then log back in and"
  echo "      run this script again. Everything works there."
  echo "============================================================"
  # Force X11 so at least the UI + hotkeys work; capture still won't.
  env -u ELECTRON_RUN_AS_NODE GDK_BACKEND=x11 \
    ./node_modules/electron/dist/electron . "${COMMON[@]}" --ozone-platform=x11 "$@"
else
  # Xorg/X11 session: native capture + hotkeys + always-on-top. No flags needed.
  echo "[run-linux] X11/Xorg session detected — full functionality available."
  env -u ELECTRON_RUN_AS_NODE \
    ./node_modules/electron/dist/electron . "${COMMON[@]}" "$@"
fi
