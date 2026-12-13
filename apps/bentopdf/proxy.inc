# DNS do Docker, resolvido por requisicao: o portal sobe mesmo se o sub-app estiver reiniciando.
resolver 127.0.0.11 valid=10s ipv6=off;
set $bentopdf_upstream http://bentopdf:8080;
proxy_pass $bentopdf_upstream;
proxy_http_version 1.1;
proxy_set_header Host $http_host;
proxy_set_header X-Forwarded-For $remote_addr;

# O BentoPDF manda os proprios COOP/COEP (same-origin / credentialless) e CSP, que passam
# como vierem. Declarar um add_header aqui impede o location de herdar os do portal
# (COEP require-corp), evitando cabecalhos duplicados.
add_header X-Virki-Sub-App bentopdf always;
include /etc/nginx/apps/_common/security-headers.inc;
