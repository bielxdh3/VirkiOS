# Inventario de ferramentas - sharevb/it-tools (clone local)

**Total de ferramentas: 486** (pastas em `src/tools/` com `index.ts` e `defineTool`, excluindo `network-utils`, que e so helper de configuracao).

Contagem por "Onde roda":

- browser: 442
- browser+wasm: 20
- external API: 16
- server: 8
- indeterminado: 0

Criterios: classificacao feita por leitura estatica (grep/regex) do codigo da pasta da ferramenta; nada foi executado nem instalado. `server` = depende de backend companheiro configuravel (URL padrao localhost), que nao esta neste repo. `external API` inclui chamadas a terceiros, URLs digitadas pelo usuario e iframes de sites de terceiros. Para `browser+wasm` com modelos/dados baixados por CDN, a nota aparece na evidencia.

| Ferramenta | Categoria | Onde roda | Evidência (caminho/URL chamada) |
|---|---|---|---|
| 0-10 V converter | Automation | browser | `src/tools/voltage-0-10v-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| 4-20 mA converter | Automation | browser | `src/tools/current-loop-4-20ma-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Analog scaling calculator | Automation | browser | `src/tools/analog-scaling-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Barcode generator | Barcodes | browser | `src/tools/barcode-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Barcode Reader | Barcodes | browser | `src/tools/barcode-reader/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| EPC QRCode Generator | Barcodes | browser | `src/tools/epc-qrcode-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| GTIN Validator | Barcodes | browser | `src/tools/gtin-validator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Matter QR code decoder | Barcodes | browser | `src/tools/matter-qr-code-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| QR Code decoder | Barcodes | browser | `src/tools/qr-code-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| QR Contact Info generator | Barcodes | browser | `src/tools/qr-contact-info-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| qr-code-generator | Barcodes | browser | `fetch(qrcode.value)` em `qr-code-generator.vue:140` le um blob/data URL local |
| wifi-qr-code-generator | Barcodes | browser | `src/tools/wifi-qr-code-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Bash Cheatsheet | Cheatsheets | browser | `src/tools/bash-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| chmod Command Cheatsheet | Cheatsheets | browser | `src/tools/chmod-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Common Regex Cheatsheet | Cheatsheets | browser | `src/tools/common-regex-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CSS Selectors Cheatsheet | Cheatsheets | browser | `src/tools/css-selectors-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Cheatsheet | Cheatsheets | browser | `src/tools/docker-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Compose cheatsheet | Cheatsheets | browser | `src/tools/docker-compose-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker SWARM cheatsheet | Cheatsheets | browser | `src/tools/docker-swarm-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Dockerfile cheatsheet | Cheatsheets | browser | `src/tools/dockerfile-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Git cheatsheet | Cheatsheets | browser | `src/tools/git-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Git Semantic Commit Cheatsheet | Cheatsheets | browser | `src/tools/git-semantic-commit-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Jq Cheatsheet | Cheatsheets | browser | `src/tools/jq-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSONPath Syntax Cheatsheet | Cheatsheets | browser | `src/tools/jsonpath-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| K8s Cheatsheet | Cheatsheets | browser | `src/tools/k8s-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown Cheat Sheet | Cheatsheets | browser | `src/tools/markdown-cheatsheet/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Nano CheatSheet | Cheatsheets | browser | `src/tools/nano-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Nginx Cheatsheet | Cheatsheets | browser | `src/tools/nginx-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Powershell Cheatsheet | Cheatsheets | browser | `src/tools/powershell-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Regex cheatsheet | Cheatsheets | browser | `src/tools/regex-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Screen Command Cheatsheet | Cheatsheets | browser | `src/tools/screen-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Sed cheatsheet | Cheatsheets | browser | `src/tools/sed-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Tmux Command Cheatsheet | Cheatsheets | browser | `src/tools/tmux-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| VIM Cheatsheet | Cheatsheets | browser | `src/tools/vim-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| XPath Syntax Cheatsheet | Cheatsheets | browser | `src/tools/xpath-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Zellij Command Cheatsheet | Cheatsheets | browser | `src/tools/zellij-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ZPool Cheatsheet | Cheatsheets | browser | `src/tools/zpool-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Base64 file converter | Converters | browser | `src/tools/base64-file-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Base64 Hex array encoder/decoder | Converters | browser | `src/tools/base64-hex-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Base64 string encoder/decoder | Converters | browser | `src/tools/base64-string-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Csv to Data | Converters | browser | `src/tools/csv-to-data/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Data Storage Unit converter | Converters | browser | `src/tools/data-storage-unit-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| dBm mW Converter | Converters | browser | `src/tools/dbm-mw-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Email normalizer | Converters | browser | `src/tools/email-normalizer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Energy Consumption and Expense Computer | Converters | browser | `src/tools/energy-computer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Env Variables Format Converter | Converters | browser | `src/tools/env-variables-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Excel to data | Converters | browser | `src/tools/excel-to-data/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Geographic Coordinates Converter | Converters | browser | Leaflet em `geo-coordinates-converter.vue:248` carrega tiles de `https://tile.openstreetmap.org` (ou `tile-url` configurado) |
| integer-base-converter | Converters | browser | `src/tools/integer-base-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Many Units Converter | Converters | browser | `src/tools/many-units-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Properties converter | Converters | browser | `src/tools/properties-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Roman numeral converter | Converters | browser | `src/tools/roman-numeral-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text to Unicode | Converters | browser | `src/tools/text-to-unicode/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text to UTF-8 binary | Converters | browser | `src/tools/text-to-binary/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Torrent to Magnet | Converters | browser | `src/tools/torrent-to-magnet/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ULID generator | Converters | browser | `src/tools/ulid-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| unicode-characters-to-java-entities-converter | Converters | browser | `src/tools/unicode-characters-to-java-entities-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| AGE Cryptography | Crypto | browser+wasm | WebAssembly Go em `src/tools/age-crypto/age-crypto.vue:52`; `/age-wasm/age.wasm` servido pelo proprio app |
| Ansible vault crypt decrypt | Crypto | browser | `src/tools/ansible-vault-crypt-decrypt/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Argon2 Hasher | Crypto | browser+wasm | `hash-wasm` em `src/tools/argon2-hash/argon2-hash.vue` |
| Bcrypt | Crypto | browser | `src/tools/bcrypt/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Bech32 Encoder/Decoder | Crypto | browser | `src/tools/bech32/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Certificate/Key parser | Crypto | browser | `src/tools/certificate-key-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CRC calculator | Crypto | browser | `src/tools/crc-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CSR Generator | Crypto | browser | `src/tools/csr-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ECDSA key pair generator | Crypto | browser | `src/tools/ecdsa-key-pair-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Ed25519 key pair generator | Crypto | browser | `src/tools/ed25519-key-pair-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Encrypt / decrypt text | Crypto | browser | `src/tools/encryption/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| File Hasher | Crypto | browser+wasm | `hash-wasm` em `src/tools/file-hasher/file-hasher.vue` |
| Hash text | Crypto | browser+wasm | `hash-wasm` em `src/tools/hash-text/hash-text.vue` |
| Hmac generator | Crypto | browser | `src/tools/hmac-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Jasypt String Encryption | Crypto | browser | `src/tools/jasypt-string-encryption/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JWT Generator | Crypto | browser | `src/tools/jwt-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JWT parser | Crypto | browser | `src/tools/jwt-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Niceware Bytes to Passphrase | Crypto | browser | `src/tools/niceware-bytes-to-passphrase/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Paseto/PASERK Local | Crypto | browser | `src/tools/paseto-encryption/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Paseto/PASERK Public/Private | Crypto | browser | `src/tools/paseto-signing/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| PGP encryption | Crypto | browser | `src/tools/pgp-encryption/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| PGP File Encryption | Crypto | browser | `src/tools/pgp-file-encryption/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| PGP keygen | Crypto | browser | `src/tools/pgp-keygen/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RSA encryption | Crypto | browser | `src/tools/rsa-encryption/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RSA key pair generator | Crypto | browser | `src/tools/rsa-key-pair-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RSA/DSA/ECDSA Signer and Verifier | Crypto | browser | `src/tools/rsa-ecdsa-signing/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SAML Parser | Crypto | browser | `src/tools/saml-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Shamirs Secret Sharing | Crypto | browser | `src/tools/shamirs-secret-sharing/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SSH Key Format Converter | Crypto | browser | `src/tools/ssh-key-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SSL Certificate converter | Crypto | browser | `src/tools/ssl-cert-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| X509 certificate generator | Crypto | browser | `src/tools/x509-certificate-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| BMI Calculator | Data | browser | `src/tools/bmi-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Calendar Converter | Data | browser | `src/tools/calendar-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Credit Card Checker | Data | browser | `src/tools/credit-card-checker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Currency Converter | Data | external API | `fetchFn` em `src/tools/currency-converter/currency-rates.ts:18`; URL padrao `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/` (configuravel em tools-settings) |
| Explain Shell Command | Data | external API | `<iframe :src>` em `src/tools/explainshell/explainshell.vue:64` apontando para `https://explainshell.com/explain?cmd=...` (ou URL configurada) |
| IBAN validator and parser | Data | browser | `src/tools/iban-validator-and-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IES Lighting Guidelines | Data | browser | `src/tools/ies-lighting-guidelines/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ISBN Validator and Parser | Data | browser | `src/tools/isbn-validator-and-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ISO 3166 Country Codes Searcher | Data | browser | `src/tools/iso-3166-searcher/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ISO 639 Searcher | Data | browser | `src/tools/iso-639-searcher/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Luhn Validator | Data | browser | `src/tools/luhn-validator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Online Dictionary | Data | external API | `<iframe :src>` em `src/tools/online-wiktionary/online-wiktionary.vue:58` para `https://<lang>.wiktionary.org/wiki/Special:Search` |
| Phone parser and formatter | Data | browser | `src/tools/phone-parser-and-formatter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RMB Uppercase Converter | Data | browser | `src/tools/rmb-numbers/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Running Pace Calculator | Data | browser | `src/tools/running-pace-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Running Pace Planner | Data | browser | `src/tools/running-planner/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SLA calculator | Data | browser | `src/tools/sla-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Software licence compatibility | Data | browser | `src/tools/software-licence-compatibility/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Unicode Search | Data | browser | `src/tools/unicode-search/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| VAT Numbers Validator | Data | browser | `src/tools/vat-validator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Chronometer | Datetime | browser | `src/tools/chronometer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Countdown | Datetime | browser | `src/tools/countdown/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Cron/Weekday Alarm | Datetime | browser | `src/tools/cron-alarm/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Date+Durations Calculator | Datetime | browser | `src/tools/date-duration-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| date-time-converter | Datetime | browser | `src/tools/date-time-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Days Calculator | Datetime | browser | `src/tools/days-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Duration Calculator | Datetime | browser | `src/tools/duration-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ETA calculator | Datetime | browser | `src/tools/eta-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ICAL File Parser | Datetime | browser | `src/tools/ical-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ICAL Generator | Datetime | browser | `src/tools/ical-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| iCal Merger | Datetime | browser | `src/tools/ical-merger/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Time Alarm | Datetime | browser | `src/tools/time-alarm/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Timezone Converter | Datetime | browser | `src/tools/timezone-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| TTL calculator | Datetime | browser | `src/tools/ttl-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Week Numbers Converter | Datetime | browser | `src/tools/week-number-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Which Day? | Datetime | browser | `src/tools/which-day/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Cron Expression Builder | Default | browser | `src/tools/cron-expression-builder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ANSI Escape Tester | Development | browser | `src/tools/ansi-escape-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| API Tester | Development | external API | `fetch(url)` em `src/tools/api-tester/api-tester.vue:52` (URL digitada pelo usuario) |
| Cli command editor | Development | browser | `src/tools/cli-command-editor/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Code/Scripts Highlighter | Development | browser | `src/tools/code-highlighter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CSS/JS Prettify & Minify | Development | browser | `src/tools/css-js-prettify-minify/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Curl Converter | Development | browser | `src/tools/curl-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Data Faker | Development | browser | `src/tools/data-faker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Database Connection String Builder | Development | browser | `src/tools/database-connection-string-builder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Database Creation Builder | Development | browser | `src/tools/database-builder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Database Table Generator | Development | browser | `src/tools/database-table-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Django Secret Generator | Development | browser | `src/tools/django-secret-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Favicon Generator | Development | browser | `fetch(dataUrl)` em `favicon-generator.vue:63` le data URL local |
| File Splitter | Development | browser | `src/tools/file-splitter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Gitattributes Generator | Development | browser | `src/tools/gitattributes-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| GitIgnore Generator | Development | external API | `fetchFn` em `src/tools/gitignore-generator/git-templates.ts:30/60`; `https://api.github.com/repos/...` e `https://raw.githubusercontent.com/...` |
| HEX File Converter | Development | browser | `src/tools/hex-file-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Javascript Obfuscator | Development | browser | `src/tools/javascript-obfuscator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Javascript Prettifier | Development | browser | `src/tools/javascript-prettifier/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Javascript Unobfuscator/Unpacker | Development | browser | `src/tools/js-unobfuscator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to Protobuf | Development | browser | `src/tools/json-to-protobuf/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to SQL INSERT | Development | browser | `src/tools/json-to-sql-insert/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to Typescript | Development | browser | `src/tools/json-to-typescript/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| K6 Load Testing Script Generator | Development | browser | `src/tools/k6-script-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Mailto Generator | Development | browser | `src/tools/mailto-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| meta-tag-generator | Development | browser | `src/tools/meta-tag-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Picomatch Tester | Development | browser | `src/tools/picomatch-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Pomodoro Timer | Development | browser | `src/tools/pomodoro-timer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Quote Converter | Development | browser | `src/tools/quote-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SQL Minifier | Development | browser | `src/tools/sql-minifier/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SQL Parameters Generator | Development | browser | `src/tools/sql-parameters/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SQL prettify and format | Development | browser | `src/tools/sql-prettify/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Stacktrace prettier | Development | browser | `src/tools/stacktrace-prettier/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| String Escaper | Development | browser | `src/tools/string-escaper/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Swagger UI tester | Development | browser | `src/tools/swagger-ui-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Compose Format Converter | Docker | browser | `src/tools/docker-compose-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Compose to .env file | Docker | browser | `src/tools/docker-compose-to-env-file/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Compose to Docker run converter | Docker | browser | `src/tools/docker-compose-to-docker-run-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker compose to kubernetes | Docker | browser | `src/tools/docker-compose-to-kubernetes/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Compose to Quadlets | Docker | browser | `src/tools/docker-compose-to-quadlets/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Compose Validator | Docker | browser | `src/tools/docker-compose-validator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Image Downloader | Docker | server | `fetch` para `${serverHost}/download` (default `http://localhost:3000`; backend `sharevb/docker-image-download-server`, fora deste repo) |
| Docker inspect to Docker run | Docker | browser | `src/tools/docker-inspect-to-docker-run/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker Pangolin Labels | Docker | browser | `src/tools/docker-pangolin-labels/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker run to Docker compose converter | Docker | browser | `src/tools/docker-run-to-docker-compose-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker run to kubernetes | Docker | browser | `src/tools/docker-run-to-kubernetes/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Docker run to Quadlets | Docker | browser | `src/tools/docker-run-to-quadlets/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Dockerfile Label Generator | Docker | browser | `src/tools/dockerfile-label-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Kubernetes RBAC Generator | Docker | browser | `src/tools/k8s-rbac-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Traefik Docker Compose Maker | Docker | browser | `src/tools/traefik-compose-maker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Amortization Calculator | Finance | browser | `src/tools/amortization-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ActiveDirectory LDAP properties searcher | Forensic | browser | `src/tools/ad-ldap-searcher/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Bounce Email Parser | Forensic | browser | `src/tools/bounce-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Cookies Parser | Forensic | browser | `src/tools/cookies-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Dead Pixel Tester | Forensic | browser | `src/tools/dead-pixel/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| DMARC Report Analyzer | Forensic | browser | `src/tools/dmarc-report-analyzer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| DNS Propagation Tester | Forensic | server | `fetch` para `${serverHost}/<rota>` via `src/tools/network-utils/network-utils-config.ts` (default `http://localhost:8000`; backend companheiro, repo `sharevb/network-utils-ws`, fora deste repo) |
| DNS Tester | Forensic | server | `fetch` para `${serverHost}/<rota>` via `src/tools/network-utils/network-utils-config.ts` (default `http://localhost:8000`; backend companheiro, repo `sharevb/network-utils-ws`, fora deste repo) |
| Email Parser | Forensic | browser | `src/tools/email-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| EMV TLV decoder | Forensic | browser | `src/tools/emv-tlv-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ETH Transaction Decoder | Forensic | browser | `src/tools/eth-transaction-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| File Type Detector | Forensic | browser | `src/tools/file-type/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| floating-point-number-converter | Forensic | browser | `src/tools/floating-point-number-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| GZip/Deflate converter | Forensic | browser | `src/tools/gzip-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Hex Encoder/Decoder | Forensic | browser | `src/tools/hex-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTTPS Tester | Forensic | server | `fetch` para `${serverHost}/<rota>` via `src/tools/network-utils/network-utils-config.ts` (default `http://localhost:8000`; backend companheiro, repo `sharevb/network-utils-ws`, fora deste repo) |
| Keyboard Tester | Forensic | browser | `src/tools/keyboard-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Keycode info | Forensic | browser | `src/tools/keycode-info/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Middle-Endian Converter | Forensic | browser | `src/tools/middle-endian-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| MIME Encoding Converter | Forensic | browser | `src/tools/mime-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| MongoDB ObjectId Converter | Forensic | browser | `src/tools/mongo-objectid-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Nmap Command Builder | Forensic | browser | `src/tools/nmap-command-builder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Outlook MSG Parser | Forensic | browser | `src/tools/outlook-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Outlook Safelink decoder | Forensic | browser | `src/tools/safelink-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Parquet files Reader | Forensic | browser | `src/tools/parquets-reader/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Resistor Calculator | Forensic | browser | `src/tools/resistor-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RJ45 Cat6 Wiring Cheatsheet | Forensic | browser | `src/tools/rj45-memo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Sensitive data masker | Forensic | browser | `src/tools/sensitive-data-masker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Serial Port Console | Forensic | browser | `src/tools/serial-console/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Sharepoint Share Url Decoder | Forensic | browser | `src/tools/sharepoint-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Short Urls Expander | Forensic | external API | `XMLHttpRequest` HEAD em `src/tools/short-urls-expander/short-urls-expander.vue:28` via proxy CORS padrao `//cors.outils-libre.org` |
| SMART Raw Converter | Forensic | browser | `src/tools/smart-raw-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Snowflake ID extractor | Forensic | browser | `src/tools/snowflake-id-extractor/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Sound Tester | Forensic | browser | `src/tools/sound-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| TCPDump Generator | Forensic | browser | `src/tools/tcpdump-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text Charset Detector/Decoder | Forensic | browser | `src/tools/charset-detector/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| URL Builder | Forensic | browser | `src/tools/url-builder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| URL parser | Forensic | browser | `src/tools/url-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Card Picker | Gaming | browser | `src/tools/card-picker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Coin Flipper | Gaming | browser | `src/tools/coin-flipper/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Dice Roller | Gaming | browser | `src/tools/dice-roller/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Fortune wheel | Gaming | browser | `src/tools/fortune-wheel/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| BIP39 passphrase generator | Generators | browser | `src/tools/bip39-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Diceware Password Generator | Generators | browser | `src/tools/diceware-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| NanoIDs generator | Generators | browser | `src/tools/nanoid-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Numeronym generator | Generators | browser | `src/tools/numeronym-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| otp-code-generator-and-validator | Generators | browser | `src/tools/otp-code-generator-and-validator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Passphrase Generator | Generators | browser | `src/tools/passphrase-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Pin Code Generator | Generators | browser | `src/tools/pin-code-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Random numbers generator | Generators | browser | `src/tools/random-numbers-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Token generator | Generators | browser | `src/tools/token-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| UUID converter | Generators | browser | `src/tools/uuid-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| UUIDs generator | Generators | browser | `src/tools/uuid-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Camera recorder | Images | browser | `src/tools/camera-recorder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Crop image | Images | browser | `src/tools/crop-image/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| GIF to MP4 | Images | browser+wasm | `@ffmpeg/ffmpeg` + `@ffmpeg/core` (wasm) em `src/tools/gif-to-mp4/gif-to-mp4.vue:9` |
| HEIC Converter | Images | browser+wasm | `heic-convert/browser` (`heic-converter.vue:4`); inferido: usa libheif compilado em wasm. node_modules ausente, nao verificado no codigo do pacote |
| ICO/PNG converter | Images | browser | `src/tools/ico-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Image Color Inverter | Images | browser | `src/tools/image-color-inverter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Image Comparer | Images | browser | `src/tools/image-comparer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Image EXIF/Metadata/GPS/JPEG Quality reader | Images | browser | `src/tools/image-exif-reader/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Image Formats Converter | Images | browser+wasm | `@resvg/resvg-wasm` (`image-converter.service.ts:2`) e `webp-converter-browser`; wasm local via `fetch(resvgWasmUrl)` |
| Image resizer | Images | browser | `src/tools/image-resizer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Image to SVG (potrace) | Images | browser+wasm | `esm-potrace-wasm` e `vtracer` wasm (`src/tools/potrace/colorVTracer.ts`) |
| OCRize image and PDF | Images | browser+wasm | `tesseract.js` + `tesseract.js-core` wasm (`ocr-image.vue:6-7`); dados de idioma via CDN ou `lang-url` configuravel |
| Paste Image | Images | browser | `src/tools/paste-image/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Remove EXIF | Images | browser | `src/tools/remove-exif/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Remove Image Background | Images | browser+wasm | `@huggingface/transformers` (ONNX/WASM) em `src/tools/remove-background/`; modelos baixados do Hugging Hub ou de `models-url` |
| SVG Previewer | Images | browser | `src/tools/svg-previewer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Watermarker | Images | browser | `src/tools/watermarker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CSV to JSON | JSON | browser | `src/tools/csv-to-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Jq/JSONPath Tester | JSON | browser+wasm | `jq-wasm` em `src/tools/jq-tester/jq-tester.vue:5` |
| JS to JSON converter | JSON | browser | `src/tools/javascript-to-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON diff | JSON | browser | `src/tools/json-diff/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON Editor | JSON | browser | `src/tools/json-editor/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json Escaper/Unescaper | JSON | browser | `src/tools/json-escaper/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON Flattener/Unflattener | JSON | browser | `src/tools/json-flatten-nestify/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON Linter | JSON | browser | `src/tools/json-linter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON Merger | JSON | browser | `src/tools/json-merger/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON minify | JSON | browser | `src/tools/json-minify/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json Patch Tester | JSON | browser | `src/tools/json-patch/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json Query | JSON | browser | `src/tools/json-query/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json Size Analyzer | JSON | browser | `src/tools/json-size-analyzer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON sort master | JSON | browser | `src/tools/json-sort-master/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json string converter | JSON | browser | `src/tools/json-string-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to .env | JSON | browser | `src/tools/json-to-env/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to C# | JSON | browser | `src/tools/json-to-csharp/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to CSV | JSON | browser | `src/tools/json-to-csv/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to Data | JSON | browser | `src/tools/json-to-data/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to Go | JSON | browser | `src/tools/json-to-go/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to Java Entity | JSON | browser | `src/tools/json-to-java/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to JS converter | JSON | browser | `src/tools/json-to-javascript/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to MessagePack | JSON | browser | `src/tools/json-to-msgpack/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to object | JSON | browser | `src/tools/json-to-object/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to PHP Code | JSON | browser | `src/tools/json-to-php/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to PHP-Array | JSON | browser | `src/tools/json-to-php-array/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to Python | JSON | browser | `src/tools/json-to-python/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to Schema | JSON | browser | `src/tools/json-to-schema/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Json to SQL DDL | JSON | browser | `src/tools/json-to-sql-ddl/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to TOML | JSON | browser | `src/tools/json-to-toml/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to TS | JSON | browser | `src/tools/json-to-ts/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to XML | JSON | browser | `src/tools/json-to-xml/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to YAML converter | JSON | browser | `src/tools/json-to-yaml-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| json-viewer | JSON | external API | `fetch` em `src/tools/json-viewer/schema-catalog.ts:26` e `useJsonSchemaValidation.ts:45`; catalogo padrao `https://www.schemastore.org/api/json/catalog.json` |
| Message Pack to JSON | JSON | browser | `src/tools/msgpack-to-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ObjGen to JSON | JSON | browser | `src/tools/objgen-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| PHP-Array to JSON | JSON | browser | `src/tools/php-array-to-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Epub to Markdown | Markdown | browser | `src/tools/epub-to-markdown/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Format Converter | Markdown | browser | `src/tools/markdown-format-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML to markdown | Markdown | browser | `src/tools/html-to-markdown/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown Diff | Markdown | browser | `src/tools/markdown-diff/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown Editor | Markdown | browser | `src/tools/markdown-editor/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown Lorem Ipsum | Markdown | browser | `src/tools/markdown-lorem-ipsum/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown preview | Markdown | browser | `src/tools/markdown-preview/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown Table Generator | Markdown | browser | `src/tools/markdown-table-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown Table Prettifier | Markdown | browser | `src/tools/markdown-table-prettifier/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown to data | Markdown | browser | `src/tools/markdown-to-data/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown to DOCX | Markdown | browser | `src/tools/markdown-to-docx/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown to HTML | Markdown | browser | `src/tools/markdown-to-html/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown to Text | Markdown | browser | `src/tools/markdown-to-text/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Markdown toc generator | Markdown | browser | `src/tools/markdown-toc-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Paste as Markdown | Markdown | browser | `src/tools/paste-as-markdown/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Binary Calculator | Maths | browser | `src/tools/binary-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Fraction Decimal Converter | Maths | browser | `src/tools/fraction-decimal-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Math evaluator | Maths | browser | `src/tools/math-evaluator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Math Formats Converter | Maths | browser+wasm | `mitex-wasm` em `src/tools/math-formats-converter/math-formats-converter.vue:4` |
| Math OCR | Maths | browser+wasm | `@huggingface/transformers` (ONNX/WASM) em `src/tools/math-ocr/` e `src/utils/transformers-env.ts`; modelos baixados do Hugging Hub ou de `models-url` configurado |
| Tip calculator | Maths | browser | `src/tools/tip-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Trigonometric/Equation Curve Visualizer | Maths | browser | `src/tools/trigo-viewer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Aspect Ratio Calculator | Measurement | browser | `src/tools/aspect-ratio-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Benchmark builder | Measurement | browser | `src/tools/benchmark-builder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Geo distance calculator | Measurement | browser | `src/tools/geo-distance-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Percentage calculator | Measurement | browser | `src/tools/percentage-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Apache LogRotate Generator | Network | browser | `src/tools/logrotate-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ARPA Decoder | Network | browser | `src/tools/arpa-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Basic auth generator | Network | browser | `src/tools/basic-auth-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| BIMI DNS Generator | Network | browser | `src/tools/bimi-dns-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Chmod calculator | Network | browser | `src/tools/chmod-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Cloudflare DNS/RDAP Queries | Network | external API | `fetch` em `src/tools/dns-query/dns-query.service.ts:46` para `https://cloudflare-dns.com/dns-query`; `:105` para `https://rdap.org/domain/...` |
| Crontab generator | Network | browser | `src/tools/crontab-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Curl Command Generator | Network | browser | `src/tools/curl-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Data Transfer Rate Calculator | Network | browser | `src/tools/data-transfer-rate-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| DKIM DNS Generator | Network | browser | `src/tools/dkim-dns-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| DMARC DNS Generator | Network | browser | `src/tools/dmarc-dns-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| DNS Queries | Network | external API | import `query` de `dns-query` (DoH, provedor externo) em `src/tools/dns-queries/dns-queries.vue:3` |
| DNSBL Checker | Network | external API | `fetch(url)` em `src/tools/dnsbl-checker/dnsbl-checker.vue:81/122` para DNS-over-HTTPS `https://cloudflare-dns.com/dns-query?name=...` |
| firewalld command line generator | Network | browser | `src/tools/firewalld-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| FStab Generator | Network | browser | `src/tools/fstab-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HAR Sanitizer | Network | browser | `src/tools/har-sanitizer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HDD calculator | Network | browser | `src/tools/hdd-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTAccess generator | Network | browser | `src/tools/htaccess-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Htpasswd/htaccess generator | Network | browser | `src/tools/htpasswd-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Integers to IPv4/IPv6 | Network | browser | `src/tools/integers-to-ip/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IP Geo Location | Network | external API | `fetch` em `src/tools/ip-geo-location/ip-geo-location.vue:41` (servico de geolocalizacao de terceiro, `ipinfo.io`) |
| IP Subnets Exclude Calculator | Network | browser | `src/tools/ip-include-exclude/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Iptables Generator | Network | browser | `src/tools/iptables-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IPv4 address converter | Network | browser | `src/tools/ipv4-address-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IPv4 range expander | Network | browser | `src/tools/ipv4-range-expander/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IPv4 subnet calculator | Network | browser | `src/tools/ipv4-subnet-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IPv4 Subnets Lister | Network | browser | `src/tools/ipv4-subnets-list/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IPv4-6/IPRange/CIDR in IPRange/CIDR/IPMask | Network | browser | `src/tools/cidr-in-cidr/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Ipv4/6 CIDR to IP Range Calculator | Network | browser | `src/tools/ip-cidr-to-range/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IPv4/6 Range to CIDR(s) Calculator | Network | browser | `src/tools/ip-range-to-cidr/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Ipv6 address converter | Network | browser | `src/tools/ipv6-address-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Ipv6 subnet calculator | Network | browser | `src/tools/ipv6-subnet-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| IPv6 ULA generator | Network | browser | `src/tools/ipv6-ula-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| MAC Address Converter | Network | browser | `src/tools/mac-address-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| MAC address generator | Network | browser | `src/tools/mac-address-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| MAC address lookup | Network | browser | `src/tools/mac-address-lookup/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Microphone Tester | Network | browser | `src/tools/mic-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Multi link downloader | Network | external API | `fetch(url)` em `src/tools/multi-link-downloader/multi-link-downloader.service.ts:26/94` (links do usuario; proxy opcional `sharevb/cors-anywhere`) |
| My IP Address | Network | external API | `fetch` em `src/tools/my-ip/my-ip.vue:39/50` para `//api4.ipify.org` e `//api6.ipify.org` |
| Nginx formatter | Network | browser | `src/tools/nginx-formatter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Option43 generator | Network | browser | `src/tools/option43-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Password strength analyser | Network | browser | `src/tools/password-strength-analyser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Ping | Network | server | `fetch` para `${serverHost}/<rota>` via `src/tools/network-utils/network-utils-config.ts` (default `http://localhost:8000`; backend companheiro, repo `sharevb/network-utils-ws`, fora deste repo) |
| Port Numbers | Network | browser | `src/tools/port-numbers/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| PTR DNS Generator | Network | browser | `src/tools/ptr-dns-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Punycode Converter | Network | browser | `src/tools/punycode-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RAID Calculator | Network | browser | `src/tools/raid-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RAID Reliability Calculator | Network | browser | `src/tools/mttdl-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Random port generator | Network | browser | `src/tools/random-port-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Restic Command Generator | Network | browser | `src/tools/restic-command-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Rsync Generator | Network | browser | `src/tools/rsync-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Shell Commands Formatter | Network | browser | `src/tools/shell-formatter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Shell Commands Linearizer | Network | browser | `src/tools/shell-linearizer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Shutdown Command Generator | Network | browser | `src/tools/shutdown-command-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SIP Authorization | Network | browser | `src/tools/sip-auth/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SPF DNS generator | Network | browser | `src/tools/spf-dns-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| TCP/UDP Port Tester | Network | server | `new WebSocket(wsUrl)` com URL vinda de `useNetworkUtilsConfig` (bridge `sharevb/ws-tcp-udp-bridge`, fora deste repo) |
| UFW Command Generator | Network | browser | `src/tools/ufw-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| URL Redirection Checker | Network | server | `fetch` para `${serverHost}/<rota>` via `src/tools/network-utils/network-utils-config.ts` (default `http://localhost:8000`; backend companheiro, repo `sharevb/network-utils-ws`, fora deste repo) |
| Visual Subnet Calculator | Network | browser | `src/tools/visual-subnet-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Websocket tester | Network | external API | `new WebSocketImpl(...)` em `src/tools/websocket-tester/websocket-tester.service.ts:45` (URL digitada pelo usuario) |
| Whois Checker | Network | browser | so `window.open` para `https://www.iana.org/whois?q=...` (`iana-whois-checker.vue:15`) |
| Wireguard Config Generator | Network | browser | `src/tools/wireguard-config-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| WPA PSK generator | Network | browser | `src/tools/wpa-psk-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| X-VR-SpamCause Decoder | Network | browser | `src/tools/x-vr-spamcause-decoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ZPOOL RAID calculator | Network | browser | `src/tools/zpool-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Zxcvbn Password Strength | Network | browser | `src/tools/zxcvbn-password-strength/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML to PDF | PDF | server | `fetch` para `${serverHost}/pdf/url` e `/pdf/html` (default `http://localhost:3000`; backend `sharevb/puppeteer-htmltopdf`, fora deste repo) |
| PDF Compressor | PDF | browser+wasm | `ghostscript-wasm-esm` em `src/tools/pdf-compressor/pdf-compressor.vue:4` |
| Pdf Concatener | PDF | browser+wasm | `qpdf-wasm-esm-embedded` em `src/tools/pdf-concat/pdf-concat.vue:4` |
| Pdf Decrypt and Unlock | PDF | browser+wasm | `qpdf-wasm-esm-embedded` em `src/tools/pdf-unlock/pdf-unlock.vue:4` |
| Pdf Encrypt | PDF | browser+wasm | `qpdf-wasm-esm-embedded` em `src/tools/pdf-encrypt/pdf-encrypt.vue:4` |
| Pdf Linearize/FastWeb | PDF | browser+wasm | `qpdf-wasm-esm-embedded` em `src/tools/pdf-linearize/pdf-linearize.vue:4` |
| Pdf Page Extractor | PDF | browser+wasm | `qpdf-wasm-esm-embedded` em `src/tools/pdf-extract/pdf-extract.vue:4` |
| PDF signature checker | PDF | browser | `src/tools/pdf-signature-checker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| PDF Text Extractor | PDF | browser | `src/tools/pdf-text-extractor/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Acceleration Converter | Physics | browser | `src/tools/acceleration-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Angle Units Converter | Physics | browser | `src/tools/angle-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Area Units Converter | Physics | browser | `src/tools/area-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Energy Units Converter | Physics | browser | `src/tools/energy-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Fitness Computer | Physics | browser | `src/tools/fitness-computer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Food Energy Converter | Physics | browser | `src/tools/food-energy-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Force Units Converter | Physics | browser | `src/tools/force-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Frequency Converter | Physics | browser | `src/tools/frequency-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Illuminance Converter | Physics | browser | `src/tools/illuminance-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Length Units Converter | Physics | browser | `src/tools/length-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Mass Units Converter | Physics | browser | `src/tools/mass-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Power Converter | Physics | browser | `src/tools/power-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Pressure Units Converter | Physics | browser | `src/tools/pressure-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SI Prefixes Converter | Physics | browser | `src/tools/si-prefixes-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Speed Converter | Physics | browser | `src/tools/speed-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Temperature converter | Physics | browser | `src/tools/temperature-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Volume Flow Rate Converter | Physics | browser | `src/tools/volume-flow-rate-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Volume Units Converter | Physics | browser | `src/tools/volume-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| AI Prompt Splitter | Text | browser | `src/tools/ai-prompt-splitter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ASCII Art Text Generator | Text | browser | `src/tools/ascii-text-drawer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Case converter | Text | browser | `src/tools/case-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Citation Generator | Text | browser | `src/tools/citation-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CLI Banner Generator | Text | browser | `src/tools/cli-banner-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Distinct Words | Text | browser | `src/tools/distinct-words/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Duplicate Lines Finder | Text | browser | `src/tools/duplicate-line-finder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Emoji picker | Text | browser | `src/tools/emoji-picker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Extract text from HTML | Text | browser | `src/tools/extract-text-from-html/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Folder Structure Diagram | Text | browser | `src/tools/folder-structure-diagram/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Font Compare | Text | external API | `fetch(url)` em `src/tools/font-compare/font-compare.vue:126` (CSS/URL digitada pelo usuario) |
| GPT Token Encoder/Decoder | Text | browser | `src/tools/gpt-token-encoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| GPT Token Estimator | Text | browser | `src/tools/gpt-token-estimator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| I and L Checker | Text | browser | `src/tools/i-and-l-checker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Image to ASCII Art | Text | browser | `src/tools/image-to-ascii-art/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| JSON to TOON | Text | browser | `src/tools/json-to-toon/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Keyboard Layout Converter | Text | browser | `src/tools/keyboard-layout-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Levenshtein Calculator | Text | browser | `src/tools/levenshtein-calculator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| List converter | Text | browser | `src/tools/list-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Lists Comparer | Text | browser | `src/tools/list-comparer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Lorem ipsum generator | Text | browser | `src/tools/lorem-ipsum-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Mermaid exporter | Text | browser | `src/tools/mermaid-exporter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Morse Code Converter | Text | browser | `src/tools/morse-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Pack files for AI | Text | browser | `src/tools/pack-files-for-ai/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Random Line Picker | Text | browser | `src/tools/random-line-picker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Regex Tester | Text | browser | `src/tools/regex-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| RSVP Reader | Text | browser | `src/tools/rsvp-reader/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Rune converter | Text | browser | `src/tools/rune-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Sed Command generator | Text | browser | `src/tools/sed-command-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Smart Text Replacer and Linebreaker | Text | browser | `src/tools/smart-text-replacer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Social Link Sharer | Text | browser | `src/tools/social-link-sharer/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| String obfuscator | Text | browser | `src/tools/string-obfuscator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Tab to Spaces | Text | browser | `src/tools/tab-to-spaces/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text diff | Text | browser | `src/tools/text-diff/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text statistics | Text | browser | `src/tools/text-statistics/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text to NATO alphabet | Text | browser | `src/tools/text-to-nato-alphabet/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text to Unicode Names | Text | browser | `src/tools/text-to-unicode-names/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Text Translator | Text | browser+wasm | `@huggingface/transformers` (ONNX/WASM) em `src/tools/translator/`; modelos baixados do Hugging Hub ou de `models-url` |
| TOON to JSON | Text | browser | `src/tools/toon-to-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Unicode Formatter | Text | browser | `src/tools/unicode-formatter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Unicode to GSM-7 | Text | browser | `src/tools/unicode-to-gsm7/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Whitespace Cleaner | Text | browser | `src/tools/whitespace-cleaner/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Zalgo Generator/Banner | Text | browser | `src/tools/zalgo/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| TOML Linter | TOML | browser | `src/tools/toml-linter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| TOML to JSON | TOML | browser | `src/tools/toml-to-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| TOML to YAML | TOML | browser | `src/tools/toml-to-yaml/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Color Contrast Checker | Web | browser | `src/tools/color-contrast-checker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Color converter | Web | browser | `src/tools/color-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Color Wheel | Web | browser | `src/tools/color-wheel/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CSS Gradient Generator | Web | browser | `src/tools/css-gradient-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Css prettifier | Web | browser | `src/tools/css-prettifier/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CSS Units Converter | Web | browser | `src/tools/css-units-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| CSS XPath Converter | Web | browser | `src/tools/css-xpath-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Device information | Web | browser | `src/tools/device-information/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Encode/decode url formatted strings | Web | browser | `src/tools/url-encoder/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Escape HTML entities | Web | browser | `src/tools/html-entities/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML cleaner | Web | browser | `src/tools/html-cleaner/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML Minifier | Web | browser | `src/tools/html-minifier/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML Prettifier | Web | browser | `src/tools/html-prettifier/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML to data | Web | browser | `src/tools/html-to-data/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML to XHTML | Web | browser | `src/tools/html-to-xhtml/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTML WYSIWYG editor | Web | browser | `src/tools/html-wysiwyg-editor/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| HTTP status codes | Web | browser | `src/tools/http-status-codes/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Image to CSS | Web | browser | `src/tools/image-to-css/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| MIME types | Web | browser | `src/tools/mime-types/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| REM Pixel converter | Web | browser | `src/tools/rem-px-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Slugify string | Web | browser | `src/tools/slugify-string/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| SVG placeholder generator | Web | browser | `src/tools/svg-placeholder-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Url Cleaner | Web | browser | `src/tools/url-cleaner/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Url Fanger | Web | browser | `src/tools/url-fanger/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| Url Text Search Fragment Maker | Web | browser | `src/tools/url-text-fragment-maker/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| User-agent parser | Web | browser | `src/tools/user-agent-parser/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| UTM Url Generator | Web | browser | `src/tools/utm-url-generator/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| ObjGen to HTML | XML | browser | `src/tools/objgen-html/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| XML diff | XML | browser | `src/tools/xml-diff/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| XML formatter | XML | browser | `src/tools/xml-formatter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| XML Linter | XML | browser | `src/tools/xml-linter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| XML to JSON | XML | browser | `src/tools/xml-to-json/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| XPath Tester | XML | browser | `src/tools/xpath-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| XSLT tester | XML | browser | `src/tools/xslt-tester/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| YAML Flattener/Unflattener | YAML | browser | `src/tools/yaml-flatten-nestify/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| YAML Merger | YAML | browser | `src/tools/yaml-merger/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| YAML to JSON converter | YAML | browser | `src/tools/yaml-to-json-converter/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| YAML to TOML | YAML | browser | `src/tools/yaml-to-toml/`: sem fetch/XHR/WebSocket/URL de API no `index.ts` nem `.vue/.ts` da pasta (so logica JS local) |
| yaml-viewer | YAML | external API | `fetch(get(schemaUrl))` em `src/tools/yaml-viewer/useYamlSchemaValidation.ts:49`; catalogo do schemastore (configuravel) |
