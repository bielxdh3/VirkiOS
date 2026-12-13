# DNS do Docker, resolvido por requisicao: o portal sobe mesmo se o sub-app estiver reiniciando.
resolver 127.0.0.11 valid=10s ipv6=off;
set $cyberchef_upstream http://cyberchef:8080;
proxy_pass $cyberchef_upstream;
proxy_http_version 1.1;
proxy_set_header Host $http_host;
proxy_set_header X-Forwarded-For $remote_addr;

# Declarar um add_header aqui impede o location de herdar os cabecalhos do portal (COEP require-corp),
# evitando cabecalhos duplicados (mesmo padrao de apps/bentopdf/proxy.inc).
add_header X-Virki-Sub-App cyberchef always;
include /etc/nginx/apps/_common/security-headers.inc;
