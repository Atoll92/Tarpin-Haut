    # --- Tarpin Haut: what the site's server block serves (included by tarpin-haut.conf; __APP__ and __PORT__ filled in by remote-install.sh)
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

    # the game's data, from the repository's copy (cache rules: $tarpin_cache in tarpin-haut-commun.conf)
    location ~ ^/levels/.+\.pack\.\d\d$ { root __APP__; gzip off; }
    # a JavaScript module (vendor/mp4-muxer/mp4-muxer.mjs, the 4K export): the stock mime.types has no .mjs and browsers refuse a module
    # sent as application/octet-stream
    location ~ ^/(vendor|landing|data|levels)/.+\.mjs$ { root __APP__; types { } default_type text/javascript; }
    location ~ ^/(levels|vendor|data|landing)/ { root __APP__; }

    location / { try_files $uri $uri/ =404; }
