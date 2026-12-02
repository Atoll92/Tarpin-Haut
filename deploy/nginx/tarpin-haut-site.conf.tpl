# Tarpin Haut (__DOMAIN__). Written by deploy/remote-install.sh: edit the template in the repository, not this file.
# One file per domain (tarpin-haut--<domain>.conf): an older domain keeps answering, and keeps its certificate renewing, until its file is
# removed. What the sites share (rate-limit zone, maps) is in tarpin-haut-commun.conf.
# IPv6 (#V6 lines) is listened to only when another site of the box already listens on [::]:80 and [::]:443: otherwise this site would
# become the box's only, hence default, IPv6 site and answer for the other names with its own certificate. No http2 here: on the shared
# 443 socket it would switch HTTP/2 on for every site of the box.

server {
    listen 80;
#V6_80    listen [::]:80;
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
#TLS     listen 443 ssl;
#V6_443     listen [::]:443 ssl;
#TLS     server_name __DOMAIN__;
#TLS
#TLS     ssl_certificate /etc/letsencrypt/live/__DOMAIN__/fullchain.pem;
#TLS     ssl_certificate_key /etc/letsencrypt/live/__DOMAIN__/privkey.pem;
#TLS     # certbot's shared TLS settings when the box has them (the glob makes the include optional)
#TLS     include /etc/letsencrypt/options-ssl-nginx.con[f];
#TLS
#TLS     include /etc/nginx/tarpin-haut/locations.inc;
#TLS }
