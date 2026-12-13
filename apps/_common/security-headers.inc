# Headers every sub-app response needs from the portal. A location that sets its own add_header does not
# inherit the portal's (see the proxy.inc files), so this is included next to the X-Virki-Sub-App marker.
# Only HSTS lives here: the sub-apps send their own COOP/COEP/CSP, and a second copy of those would conflict.
# `$hsts_header` comes from the map in app/nginx.conf (empty, so no header, unless a trusted proxy says HTTPS).
add_header Strict-Transport-Security $hsts_header always;
