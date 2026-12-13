# DNS do Docker, resolvido por requisicao: o portal sobe mesmo se o sub-app estiver reiniciando.
resolver 127.0.0.11 valid=10s ipv6=off;
set $whisper_upstream http://whisper:8080;
proxy_pass $whisper_upstream;
proxy_http_version 1.1;
proxy_set_header Host $http_host;
proxy_set_header X-Forwarded-For $remote_addr;

# Os modelos ggml sao grandes: sem buffer em disco e sem limite de tempo curto.
proxy_buffering off;
proxy_read_timeout 300s;

# O container whisper manda os proprios COOP/COEP (same-origin / require-corp), que passam como
# vierem. Declarar um add_header aqui impede o location de herdar os do portal (cabecalhos duplicados).
add_header X-Virki-Sub-App whisper always;
include /etc/nginx/apps/_common/security-headers.inc;
