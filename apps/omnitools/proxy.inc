# DNS do Docker, resolvido por requisicao: o portal sobe mesmo se o sub-app estiver reiniciando.
resolver 127.0.0.11 valid=10s ipv6=off;
set $omnitools_upstream http://omnitools:8080;
proxy_pass $omnitools_upstream;
proxy_http_version 1.1;
proxy_set_header Host $http_host;
proxy_set_header X-Forwarded-For $remote_addr;

# Os COOP/COEP (cross-origin isolation, necessarios ao ffmpeg.wasm) vem do site.conf do proprio sub-app
# e passam como vierem. Declarar um add_header aqui impede o location de herdar os do portal
# (COEP require-corp), evitando cabecalhos duplicados.
add_header X-Virki-Sub-App omnitools always;
include /etc/nginx/apps/_common/security-headers.inc;
