    # --- Tarpin Haut: what the site's server block serves (included by tarpin-haut.conf; __APP__ and __PORT__ filled in, and the #GZS / #BRS lines kept or dropped, by remote-install.sh)
    root __APP__/dist;
    index index.html;
    client_max_body_size 1m;
    access_log /var/log/nginx/tarpin-haut.access.log;
    error_log /var/log/nginx/tarpin-haut.error.log warn;

    # headers for every answer (no location below sets its own, so none of these is lost); empty values are not sent
    add_header Cache-Control $tarpin_cache always;
    add_header Access-Control-Allow-Origin $tarpin_acao always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security $tarpin_hsts always;

    # JSON, scripts and styles are compressed; the packs, pictures and sounds are compressed already
    gzip on;
    gzip_vary on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types application/json application/javascript text/javascript text/css image/svg+xml text/plain;

    # never served: the first server's score file, databases, hidden files
    location ~ (viral-store\.json|\.sqlite|/\.) { return 404; }

    # the owner's desk is reached from the box itself only (curl http://127.0.0.1:__PORT__/api/admin/…, deploy/LISEZ-MOI.md § 8)
    location ^~ /api/admin/ { return 404; }

    # the scores API (server.ts, bound to 127.0.0.1); limits per address (an IPv6 /64 as one: $tarpin_limit_key)
    location /api/ {
        limit_req zone=tarpin_api burst=60 nodelay;
        limit_req_status 429;
        proxy_pass http://127.0.0.1:__PORT__;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }

    # Files compressed once, at each deploy, by remote-install.sh (« fichiers précompressés »: <file>.gz beside the big JSON, the scripts,
    # the styles, the pages and nature.bin; never in the repository): nginx sends them as they are instead of compressing 4.7 MB of
    # trafic.json again for every visitor. The lines marked #GZS are kept only when this nginx has the gzip_static module (nginx -V),
    # those marked #BRS only when a brotli_static module is already loaded and the `brotli` tool is there; without them, or for a
    # file that has no .gz, the answer is compressed on the fly as before. Only in the game's own locations.

    # the game's data, from the repository's copy (cache rules: $tarpin_cache in tarpin-haut-commun.conf)
    location ~ ^/levels/.+\.pack\.\d\d$ { root __APP__; gzip off; }
    # the garrigue of a calanques district (levels/<district>/nature.bin, 0.5 to 1.1 MB of packed numbers, a quarter less once
    # compressed): its type, application/octet-stream, is not in the list above
    location ~ ^/levels/[^/]+/nature\.bin$ {
        root __APP__;
        gzip_types application/octet-stream;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }
    # a JavaScript module (vendor/mp4-muxer/mp4-muxer.mjs, the 4K export): the stock mime.types has no .mjs and browsers refuse a module
    # sent as application/octet-stream
    location ~ ^/(vendor|landing|data|levels)/.+\.mjs$ {
        root __APP__; types { } default_type text/javascript;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }
    location ~ ^/(levels|vendor|data|landing)/ {
        root __APP__;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }

    # Dynamic Open Graph meta tags for shared links (?lieu=, ?parcours=, ?circuit=, ?mission=):
    # only requests carrying a share parameter hit server.ts; normal visits stay purely static in nginx,
    # and if Node is briefly restarting, @play_static / @index_static serve the static HTML with zero downtime.
    location = /play.html {
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_intercept_errors on;
        error_page 502 503 504 = @play_static;
        if ($args ~* "(^|&)(lieu|parcours|circuit|mission)=") {
            proxy_pass http://127.0.0.1:__PORT__;
            break;
        }
        try_files $uri =404;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }
    location @play_static {
        try_files /play.html =404;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }
    location = / {
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_intercept_errors on;
        error_page 502 503 504 = @index_static;
        if ($args ~* "(^|&)(lieu|parcours|circuit|mission)=") {
            proxy_pass http://127.0.0.1:__PORT__;
            break;
        }
        try_files /index.html =404;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }
    location @index_static {
        try_files /index.html =404;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }

    location / {
        try_files $uri $uri/ =404;
#GZS        gzip_static on;
#BRS        brotli_static on;
    }
