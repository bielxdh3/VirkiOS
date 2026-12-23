import { resolve } from 'node:path';

const JSON_SAMPLE = '{"value":"virki","count":2}';
const JWT_SAMPLE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
const ETH_TRANSFER_ABI = '[{"type":"function","name":"transfer","inputs":[{"name":"to","type":"address"},{"name":"amount","type":"uint256"}],"outputs":[],"stateMutability":"nonpayable"}]';
const ETH_TRANSFER_DATA = '0xa9059cbb0000000000000000000000000000000000000000000000000000000000000001000000000000000000000000000000000000000000000000000000000000002a';
const OPENSSH_SAMPLE = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINdamAGCsQq31Uv+08lkBzoO4XLz2qYjJa8CGmj3B1Ea virki-smoke@example.test';

export function smokeNumericSample(path: string, index: number): number {
  const route = path.toLowerCase();
  if (/csv-split/.test(route)) return 1;
  if (/bmi-calculator/.test(route)) return index === 0 ? 80 : 2;
  if (/number-generator|\/number\/generate/.test(route)) return index === 0 ? 10 : index === 1 ? 2 : 3;
  if (/ping/.test(route)) return 1;
  if (/csr-generator/.test(route)) return 2048;
  if (/which-day/.test(route)) return [15, 1, 2024, 2024][index] ?? 2024;
  if (/fitness-computer/.test(route)) return [30, 170, 70][index] ?? 2;
  if (/swap-csv-columns/.test(route)) return index === 0 ? 1 : 2;
  if (/base-converter/.test(route) && index === 0) return 10;
  if (/tcp-udp-port-tester/.test(route)) return 80;
  if (/port-numbers/.test(route)) return 22;
  return index === 0 ? 2 : 3;
}

export function smokeSelectOptions(path: string): string[] {
  if (path === '/gitignore-generator') return ['Node'];
  return [];
}

export function shouldFillNumericSmokeInputs(kind: string): boolean {
  return kind === 'calculator' || kind === 'generator';
}

export function smokeFieldHint(element: Element): string {
  const control = element as HTMLInputElement | HTMLTextAreaElement;
  const group = element.closest('.n-form-item, .c-input-text, [class*="form-item"]');
  const formItemLabel = element.closest('.n-form-item')?.querySelector('.n-form-item-label')?.textContent;
  let nearbyLabel = '';
  let ancestor = element.parentElement;
  for (let depth = 0; ancestor && depth < 5; depth += 1, ancestor = ancestor.parentElement) {
    const labels = [...ancestor.querySelectorAll('label, [class*="label"]')]
      .filter((label) => !label.contains(element) && label.textContent?.trim());
    if (labels.length === 1) {
      nearbyLabel = labels[0].textContent ?? '';
      break;
    }
  }
  return [
    control.getAttribute('aria-label'),
    control.getAttribute('placeholder'),
    control.labels?.[0]?.innerText,
    formItemLabel,
    nearbyLabel,
    group?.textContent,
  ].filter(Boolean).join(' ');
}

export function smokeInputValue(path: string, hint: string, inputType = 'text', index = 0): string {
  const route = path.toLowerCase();
  const field = hint.toLowerCase();
  const context = `${route} ${field}`;

  if (/audio-metadata/.test(route)) {
    if (/year/.test(field)) return '2024';
    if (/title|artist|album/.test(field)) return 'Virki smoke test';
  }
  if (/edit-image-metadata/.test(route)) {
    if (/date/.test(field)) return '2024-01-15';
    if (/author|description|copyright/.test(field)) return 'Virki smoke test';
  }

  if (/^\/ping(?:\/|$)/.test(route)) return 'example.com';
  if (/^\/ipv6-address-converter$/.test(route)) return '2001:db8::1';
  if (/^\/ip-geo-location$/.test(route)) return '8.8.8.8';
  if (/^\/short-urls-expander$/.test(route)) return 'https://example.com/';
  if (/^\/safelink-decoder$/.test(route)) return 'https://nam01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2F';
  if (/^\/websocket-tester$/.test(route) && /url/.test(field)) return 'wss://ws.postman-echo.com/raw';
  if (/^\/http-status-codes$/.test(route)) return '404';
  if (/^\/timezone-converter$/.test(route) && /posix|search/.test(field)) return 'America/New_York';
  if (/^\/sharepoint-decoder$/.test(route)) return 'https://contoso.sharepoint.com/:u:/s/Project?d=1&id=%2Fsites%2FProject%2FShared%20Documents%2Fsmoke.docx&e=abc123';
  if (/^\/trigo-viewer$/.test(route)) return 'sin(x)';
  if (/^\/nginx-formatter$/.test(route)) return 'server {\n  listen 80;\n  server_name example.test;\n  root /var/www/html;\n}';
  if (/^\/snowflake-id-extractor$/.test(route)) return /epoch/.test(field) ? '1420070400000' : '1263785187301658678';
  // The tool lists every address of the range, so a range far from its defaults freezes the page.
  if (/^\/ip-range-to-cidr$/.test(route)) return /end/.test(field) ? '192.168.1.10' : '192.168.1.1';
  if (/^\/unicode-formatter$/.test(route)) return 'Virki Unicode 42';
  if (/^\/levenshtein-calculator$/.test(route)) return index === 0 ? 'kitten' : 'sitting';
  if (/^\/uuid-converter$/.test(route)) return '550e8400-e29b-41d4-a716-446655440000';
  if (/^\/vat-validator$/.test(route)) return 'BE0477472701';
  if (/^\/days-calculator$/.test(route)) return index === 0 ? '2024-01-15 09:00:00' : '2024-01-20 18:00:00';
  if (/https-tester/.test(route)) return /port/.test(field) ? '443' : 'example.com';
  if (/multi-link-downloader/.test(route)) return 'https://example.com/';
  if (/paste-as-markdown/.test(route)) return 'Name\tCount\nVirki\t2';
  if (/censor-words|\/string\/censor/.test(route) && /symbol|character|censor with/.test(field)) return '*';
  if (/user-agent-parser/.test(route)) {
    return 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  }
  if (/list-comparer/.test(route) && /list\s*1|first list/.test(field)) return 'alpha\nshared';
  if (/list-comparer/.test(route) && /list\s*2|second list/.test(field)) return 'shared\nbeta';
  if (/iso-3166-searcher/.test(route)) return 'United States';
  if (/iso-639-searcher/.test(route)) return 'English';
  if (/emoji-picker/.test(route)) return 'smile';
  if (/\/list\/chunk$|\/list-chunk$/.test(route)) {
    return ['alpha\nbeta\ngamma', ',', ', ', '\\n', '', '', ''][index] ?? 'virki';
  }
  if (/\/list\/(?:duplicate|duplicates)$|\/list-duplicates$/.test(route) && index === 0) return 'virki\nvirki\nsmoke';
  if (/repeat-text|\/string\/repeat$/.test(route)) {
    if (index === 0) return 'Virki\nsmoke';
    if (index === 1) return '\\n';
  }
  if (/number-generator|\/number\/generate/.test(route) && /separator/.test(field)) return '\\n';
  if (/csr-generator/.test(route)) {
    if (/country/.test(field)) return 'US';
    if (/common name|domain/.test(field)) return 'example.test';
    if (/email/.test(field)) return 'smoke@example.test';
    if (/subject alternative names/.test(field)) return 'example.test';
    if (/organization unit/.test(field)) return 'QA';
    if (/organization/.test(field)) return 'Virki Smoke';
    if (/state/.test(field)) return 'California';
    if (/city/.test(field)) return 'Springfield';
  }

  if (/bip39-generator/.test(route) && /entropy|seed/.test(field)) return '000102030405060708090a0b0c0d0e0f';
  if (/bip39-generator/.test(route) && /mnemonic|passphrase/.test(field)) {
    return 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
  }
  if (/chart-maker/.test(route) && /number|data|csv/.test(field)) return 'Virki,42\nSmoke,24';
  if (/fraction-decimal-converter/.test(route) && /fraction/.test(field)) return '1/2';
  if (/swap-csv-columns/.test(route) && /column name/.test(field)) return index === 0 ? 'name' : 'count';
  if (/date-duration-calculator|duration-calculator/.test(route)) return '1h 30m\n-15s';
  if (/dns-queries/.test(route) && /name/.test(field)) return 'example.com';
  if (/dice-roller/.test(route)) return '3d6';
  if (/docker-pangolin-labels/.test(route)) {
    return 'services:\n  app:\n    image: nginx:alpine\n    labels:\n      - traefik.enable=true';
  }
  if (/emv-tlv-decoder/.test(route)) {
    return '4F07A00000000430605F2A02097882025C008407A0000000043060950500800080009A031508069C01009F02060000000001019F080200009F090200009F10120114000100000000000000E0DB2E438900FF';
  }
  if (/toon-to-json/.test(route)) return 'users[2]{id,name,role}:\n  1,Alice,admin\n  2,Bob,user';
  if (/xslt-tester/.test(route) && /xsl|stylesheet/.test(field)) {
    return '<?xml version="1.0" encoding="UTF-8"?><xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"><xsl:template match="/"><result><xsl:value-of select="/root/name"/></result></xsl:template></xsl:stylesheet>';
  }
  if (/xslt-tester/.test(route) && /xml/.test(field)) {
    return '<?xml version="1.0" encoding="UTF-8"?><root><name>Virki smoke test 123</name></root>';
  }
  if (/html-to-data/.test(route) && /html|content/.test(field)) {
    return '<table><thead><tr><th>name</th><th>count</th></tr></thead><tbody><tr><td>Virki</td><td>2</td></tr><tr><td>Smoke</td><td>3</td></tr></tbody></table>';
  }
  if (/base64-hex-converter/.test(route) && /hex array.*encode/.test(field)) return '2a';
  if (/base64-hex-converter/.test(route) && /base64.*hex array.*decode/.test(field)) return 'NDI=';
  if (/base64-string-converter/.test(route) && /base64.*decode/.test(field)) return 'aGVsbG8=';
  if (/eth-transaction-decoder/.test(route)) {
    if (/abi/.test(field)) return ETH_TRANSFER_ABI;
    if (/transaction/.test(field)) return ETH_TRANSFER_DATA;
    return index === 0 ? ETH_TRANSFER_ABI : ETH_TRANSFER_DATA;
  }
  if (/case-converter/.test(route) && /regex/.test(field)) return '';
  if (/case-converter/.test(route)) return 'Virki smoke Test 123';
  if (/math-evaluator/.test(route)) return '1 + 2 * 3';
  if (/mermaid-exporter/.test(route)) return 'graph TD\nA[Start] --> B[Finish]';
  if (/duplicate-line-finder/.test(route)) return 'virki\nvirki\nsmoke';
  if (/date-duration-calculator/.test(route)) return index === 0 ? '2024-01-15' : '2024-01-20';
  if (/ssh-key-converter/.test(route) && /key/.test(field)) return OPENSSH_SAMPLE;
  if (/software-licence-compatibility/.test(route)) return 'MIT';
  if (/vat-validator/.test(route)) return 'BE0411905847';
  if (/tcp-udp-port-tester/.test(route) && /target|host|ip/.test(field)) return 'example.com';
  if (/jwt-parser/.test(route) && /secret|signing key/.test(field)) return 'your-256-bit-secret';
  if (inputType === 'password' || /password|secret|passphrase/.test(field)) return 'Virki-smoke-secret-42!';
  if (inputType === 'email' || /email address/.test(field)) return 'smoke@example.test';
  if (inputType === 'url' || /\burl\b|website address/.test(field)) return 'https://example.test/';
  if (/jwt-parser|jwt to decode|token to decode/.test(context)) return JWT_SAMPLE;
  if (/jwt-generator/.test(route) && /payload|json/.test(field)) return JSON_SAMPLE;
  if (/jq-tester/.test(route) && /jq|jsonpath|expression/.test(field)) return '.value';
  if (/json/.test(context) && /javascript.*object|js object/.test(field)) return '({ value: "virki", count: 2 })';
  if (/xml/.test(field)) return '<root>Virki smoke test</root>';
  if (/html/.test(field)) return '<p>Virki smoke test</p>';
  if (/csv/.test(field)) return 'name,count\nvirki,2';
  if (/yaml|yml/.test(field)) return 'value: virki\ncount: 2';
  if (/json/.test(field)) return JSON_SAMPLE;
  if (/json|jsonpath|jq-tester|msgpack/.test(context)) return JSON_SAMPLE;
  if (/docker-run-to-|docker command/.test(context)) return 'docker run --rm --name virki-smoke alpine:latest';
  if (/bech32/.test(route)) return 'A12UEL5L';
  if (/\bbic\b|bank identifier/.test(field)) return 'DEUTDEFF';
  if (/gtin|ean-validator|upc-validator/.test(route)) return '4006381333931';
  if (/chmod/.test(route) && /symbolic/.test(field)) return 'rwxr-xr-x';
  if (/chmod/.test(route)) return '755';
  if (/binary-calculator/.test(route)) return '10';
  if (/credit-card/.test(route)) return '4242424242424242';
  if (/iban/.test(context)) return 'DE89370400440532013000';
  if (/isbn/.test(route)) return '9783161484100';
  if (/ipv6-ula|mac address/.test(context)) return '02:00:5e:10:00:00';
  if (/ipv6/.test(context)) return '2001:db8::1/64';
  if (/ip-range-to-cidr|ipv4-range-expander/.test(route)) return index === 0 ? '192.0.2.1' : '192.0.2.10';
  if (/ip-cidr|cidr-in-cidr|ipv4-subnet|ipv4-subnets|cidr/.test(context)) return '192.0.2.0/24';
  if (/\bipv4\b|ip address|start address|end address/.test(context)) return index === 0 ? '192.0.2.1' : '192.0.2.10';
  if (/epc-qrcode/.test(route) && /iban/.test(field)) return 'FR7630006000011234567890189';
  if (/epc-qrcode/.test(route) && /beneficiary/.test(field)) return 'Virki Smoke Test';
  if (/date|calendar/.test(context)) return '2024-01-15';
  if (/cron/.test(context)) return '*/5 * * * *';
  if (/csv/.test(context)) return 'name,count\nvirki,2';
  if (/html/.test(context)) return '<p>Virki smoke test</p>';
  if (/xml/.test(context)) return '<root>Virki smoke test</root>';
  if (/yaml/.test(context)) return 'value: virki\ncount: 2';
  if (/color|colour/.test(context)) return '#336699';
  if (/converter|calculator|number|amount|quantity|value/.test(context)) return '42';
  if (/regex|pattern/.test(context)) return 'virki';
  if (/email/.test(context)) return 'smoke@example.test';
  if (/separator/.test(context)) return ',';
  if (/currency/.test(context)) return 'USD';
  if (/domain|hostname/.test(field)) return 'example.com';
  return 'Virki smoke test 123';
}

/** File tools that do nothing until their text fields are filled. */
export function smokeFillsTextBeforeAction(path: string): boolean {
  return ['/audio-metadata', '/edit-image-metadata', '/meme-generator', '/text-overlay'].includes(path);
}

/** The comparison is the result; its Export button only opens a menu. */
export function smokeProcessesOnUpload(path: string): boolean {
  return path === '/pdf/compare-pdfs';
}

export function smokeFileFixture(accept: string, path: string, fixtureDir: string): string | undefined {
  const value = accept.toLowerCase();
  const route = path.toLowerCase();
  const file = (name: string) => resolve(fixtureDir, name);

  // Proprietary formats have no license-free test file, so these routes are reported as not verified.
  if (/^\/pdf\/(?:heic|pages|pub|vsd|wpd|wps)-to-pdf$/.test(route)) return undefined;
  const converted = /^\/pdf\/(bmp|tiff|odg|odp|ods)-to-pdf$/.exec(route)?.[1];
  if (converted) return file(`sample.${converted}`);
  // The bookmark importers reject the generic samples: the JSON one needs a list, the CSV one title,page,level.
  if (route === '/pdf/bookmark' && value === '.json') return file('sample-bookmarks.json');
  if (route === '/pdf/bookmark' && value === '.csv') return file('sample-bookmarks.csv');
  // Chromium cannot decode the MPEG-4 Part 2 picture of sample.mp4, so there is no frame to extract.
  if (route === '/video-frame-extractor') return file('sample-vp8.webm');
  if (/^\/edit-image-metadata$/.test(route)) return file('sample.jpg');
  if (/^\/vips-converter$/.test(route)) return file('face.png');
  if (/^\/file-type$/.test(route)) return file('face.png');
  if (/\/to-epub$/.test(route)) return file('sample.html');
  if (/pdf|\.pdf/.test(value)) return file('sample.pdf');
  if (/\.epub/.test(value)) return file('sample.epub');
  if (/\.docx/.test(value)) return file('sample.docx');
  if (/\.xlsx/.test(value)) return file('sample.xlsx');
  if (/\.pptx/.test(value)) return file('sample.pptx');
  if (/\.har/.test(value)) return file('sample.har');
  if (/\.ps|\.eps/.test(value)) return file('sample.ps');
  if (/\.svg/.test(value)) return file('sample.svg');
  if (/\.gif/.test(value)) return file('sample.gif');
  if (/\.srt|\.vtt|\.ass|\.ssa/.test(value)) return file('sample.srt');
  if (/\.vcf|\.vcard/.test(value)) return file('sample.vcf');
  if (/\.obj/.test(value)) return file('sample.obj');
  if (/\.stl/.test(value)) return file('sample.stl');
  if (/\.html?|text\/html/.test(value)) return file('sample.html');
  if (/\.xml/.test(value)) return file('sample.xml');
  if (/\.md|\.log/.test(value)) return file('sample.md');
  if (/image|\.png|\.jpe?g|\.webp/.test(value)) return file('face.png');
  if (/video|\.mp4|\.mov|\.webm/.test(value)) return file('sample.mp4');
  if (/audio|\.mp3|\.wav|\.m4a/.test(value)) return file('sample.mp3');
  if (/csv|\.csv/.test(value)) return file('sample.csv');
  if (/json|\.json/.test(value)) return file('sample.json');
  if (/text|\.txt/.test(value)) return file('sample.txt');

  if (route.includes('pdf-to-image')) return file('sample.pdf');
  if (route.includes('image-to-pdf')) return file('face.png');
  if (route.includes('epub-to-markdown')) return file('sample.epub');
  if (route.includes('/pdf/')) return file('sample.pdf');
  if (/image|photo|face|blur/.test(route)) return file('face.png');
  if (/video|movie/.test(route)) return file('sample.mp4');
  if (/audio|sound|music|whisper/.test(route)) return file('sample.mp3');
  if (/csv/.test(route)) return file('sample.csv');
  if (/json/.test(route)) return file('sample.json');
  if (!value || value.includes('*/*')) return file('sample.txt');
  return undefined;
}
