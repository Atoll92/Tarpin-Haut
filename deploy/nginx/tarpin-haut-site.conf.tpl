# Tarpin Haut (__DOMAIN__). Written by deploy/remote-install.sh: edit the template in the repository, not this file.
# Touches no other site: its own server_name, log files, rate-limit zone and variables (all named tarpin_*).

limit_req_zone $binary_remote_addr zone=tarpin_api:10m rate=10r/s;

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

server {
    listen 80;
    listen [::]:80;
    server_name __DOMAIN__;

    # Let's Encrypt's checks (certbot certonly --webroot -w /var/www/letsencrypt)
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/letsencrypt;
        default_type text/plain;
    }

#HTTP_ONLY    include /etc/nginx/tarpin-haut/locations.inc;
#TLS    location / { return 301 https://$host$request_uri; }
}

#TLS server {
#TLS     listen 443 ssl http2;
#TLS     listen [::]:443 ssl http2;
#TLS     server_name __DOMAIN__;
#TLS
#TLS     ssl_certificate /etc/letsencrypt/live/__DOMAIN__/fullchain.pem;
#TLS     ssl_certificate_key /etc/letsencrypt/live/__DOMAIN__/privkey.pem;
#TLS     # certbot's shared TLS settings when the box has them (the glob makes the include optional)
#TLS     include /etc/letsencrypt/options-ssl-nginx.con[f];
#TLS
#TLS     include /etc/nginx/tarpin-haut/locations.inc;
#TLS }
