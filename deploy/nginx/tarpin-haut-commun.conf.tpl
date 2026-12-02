# Tarpin Haut: what its sites share (http level). Written by deploy/remote-install.sh: edit the template in the repository, not this file.
# Touches no other site: a rate-limit zone and variables, all named tarpin_*.

# an IPv6 client counts for its /64 (one subscriber gets a whole /64): the first four groups when the address is written out
# that far; a shortened address (« 2a01:4f8::1 ») counts on its own. server.ts groups them exactly (server/ratelimit.ts, ipKey).
map $remote_addr $tarpin_limit_key {
    "~*^(?<tarpin_p64>[0-9a-f]{1,4}:[0-9a-f]{1,4}:[0-9a-f]{1,4}:[0-9a-f]{1,4}):"   $tarpin_p64;
    default                                                                          $binary_remote_addr;
}
limit_req_zone $tarpin_limit_key zone=tarpin_api:10m rate=10r/s;

# how long a browser keeps what it got
map $uri $tarpin_cache {
    ~^/api/                                  "";                                                   # the API says it itself (no-store)
    ~^/levels/.+\.pack\.\d\d$                "public, max-age=31536000, immutable";                # asked as ...?v=<version>: a new map is a new address
    ~\.parts\.json$                          "no-cache";                                           # names the version of the parts: always asked again
    ~^/vendor/                               "public, max-age=2592000, stale-while-revalidate=604800";  # three.js r180 and add-ons: a month (not immutable: their addresses carry no version)
    ~^/version\.json$                        "no-cache";                                           # the shell's « new version available » check
    ~^/(levels|vendor|data|landing)/         "public, max-age=3600, stale-while-revalidate=86400"; # a plain address: an hour, then checked (ETag)
    ~^/assets/                               "public, max-age=31536000, immutable";                # Vite's bundles, named by content
    default                                  "no-cache";                                           # pages, tarpin-engine.js / .css
}
# the game's data may be read by the GitHub Pages copy of the game
map $uri $tarpin_acao {
    ~^/(levels|vendor|data|landing)/         "*";
    default                                  "";
}
map $scheme $tarpin_hsts {
    https                                    "max-age=31536000";
    default                                  "";
}
