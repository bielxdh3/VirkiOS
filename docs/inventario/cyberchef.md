# CyberChef (gchq/CyberChef) - inventario

**Licenca:** Apache License 2.0 (LICENSE, primeira linha: "Apache License Version 2.0, January 2004").

## Operacoes por categoria (src/core/config/Categories.json)

Total de entradas: 540 (506 operacoes unicas; algumas aparecem em mais de uma categoria).

| Categoria | Operacoes | Onde roda |
|---|---|---|
| Favourites | 0 | - |
| Data format | 80 | Navegador |
| Encryption / Encoding | 95 | Navegador |
| Public Key | 33 | Navegador |
| Arithmetic / Logic | 31 | Navegador |
| Networking | 38 | Navegador (2 delas fazem requisicao de rede, ver abaixo) |
| Language | 7 | Navegador |
| Utils | 52 | Navegador |
| Date / Time | 10 | Navegador |
| Extractors | 20 | Navegador |
| Compression | 21 | Navegador |
| Hashing | 50 | Navegador |
| Code tidy | 30 | Navegador |
| Forensics | 12 | Navegador |
| Multimedia | 29 | Navegador |
| Other | 22 | Navegador |
| Flow control | 10 | Navegador |

## Operacoes que fazem requisicao de rede

| Operacao | Arquivo | Onde roda | Evidencia |
|---|---|---|---|
| HTTP request | src/core/operations/HTTPRequest.mjs | Navegador (faz rede) | `return fetch(url, config)` na linha 106; listada em Categories.json linha 268 |
| DNS over HTTPS | src/core/operations/DNSOverHTTPS.mjs | Navegador (faz rede) | `fetch(url, {headers: {"accept": "application/dns-json"}})` na linha 109; listada em Categories.json linha 269 |

Todas as demais operacoes (incluindo as outras 36 da categoria Networking, como parsers de TCP/UDP/TLS, JA3/JA4, URL encode/decode) sao classificadas como "browser", ou seja, processamento local sem rede. Busca feita por `fetch(`, `XMLHttpRequest`, `new Request(` e `DNS over HTTPS` em src/core/operations.
