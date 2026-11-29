// Callback page settings. Edit before publishing to GitHub Pages.
//
// tailscaleHosts: extra Streamer hostnames that may receive the Spotify sign-in code, in addition to
// 192.168.68.120, moode.local and 172.24.1.1 (built in, see allowlist.js).
// To use Streamer over Tailscale, add the Pi's MagicDNS name exactly as you type it in the browser,
// lowercase, without "http://", a port or a path. Find it in the Tailscale admin console (Machines)
// or with `tailscale status` on the Pi. Example:
//   window.CALLBACK_CONFIG={tailscaleHosts:['moode.tail1234.ts.net']};
// Only the default port (80 for http, 443 for https) is allowed for these names.
//
// allowLoopback: keep false on GitHub Pages. (The mock server serves its own copy of this file with
// allowLoopback:true so sign-in can be tested on localhost.)
window.CALLBACK_CONFIG={tailscaleHosts:[],allowLoopback:false};
