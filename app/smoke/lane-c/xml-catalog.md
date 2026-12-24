# Lane C XML browser output catalog

Coverage rule: a route counts only after hosted Chromium drives the built app UI and verifies the content shown to the user. The seven routes below have no file input.

## `/objgen-html`

UI: fill **ObjGen HTML definition**. There are no additional options or output formats.

| Known input | Exact generated HTML |
| --- | --- |
| `main#app.card\n  p=Hello` | `  <main id="app" class="card">\n    <p>Hello</p>\n  </main>` |

## `/xml-diff`

UI: fill **Your first XML** and **Your XML to compare**. The **Only show differences** switch defaults off and is exercised both off and on.

| First XML | XML to compare | Option | Exact visible result |
| --- | --- | --- | --- |
| `<root><value>Ada</value></root>` | `<root>\n  <value>Ada</value>\n</root>` | off | `The provided XMLs are the same` |
| `<root><keep>same</keep><name>Ada</name></root>` | `<root><keep>same</keep><name>Lin</name><id>7</id></root>` | off | `{ keep: "same", name: "Ada""Lin", id: "7", },` |
| same pair | same pair | on | `{ name: "Ada""Lin", id: "7", },` |
| `<root><broken></root>` | valid XML | n/a | visible validation message `Invalid XML format` |

## `/xml-formatter`

UI: fill **Your XML**. Exercise **Collapse content** on and off, and every integer offered by **Indent size** (0 through 10). Output is the visible formatted XML code.

| Known input | Option | Exact visible output |
| --- | --- | --- |
| `<root><child>value</child></root>` | collapse on; each indent size `n` from 0 through 10 | `<root>\n` + `n` spaces + `<child>value</child>\n</root>` |
| `<root><child>value</child></root>` | collapse off; indent size 2 | `<root>\n  <child>\n    value\n  </child>\n</root>` |
| `not XML` | n/a | visible validation message `Provided XML is not valid.` and empty output |

## `/xml-linter`

UI: type into the visible Monaco XML editor. There are no options or alternate output formats.

| Known input | Exact visible result |
| --- | --- |
| `<root><item>2</item></root>` | `Valid XML\nNo errors found. Your XML is valid!` |
| `<root><item></root>` | `Linting Error` plus the non-empty parser diagnostic for the mismatched closing tag |

## `/xml-to-json`

UI: fill **Your XML content**. There are no options or alternate output formats.

| Known input | Exact visible JSON |
| --- | --- |
| `<root code="A"><id>7</id><tag>ok</tag></root>` | `{\n  "root": {\n    "_attributes": {\n      "code": "A"\n    },\n    "id": {\n      "_text": "7"\n    },\n    "tag": {\n      "_text": "ok"\n    }\n  }\n}` |
| `not XML` | visible validation message `Provided XML is not valid.` and empty output |

## `/xpath-tester`

UI: fill **XPath Expression** and **XML**. There are no options or alternate output formats.

| XPath expression | XML | Exact visible result |
| --- | --- | --- |
| `string(/library/book/title)` | `<library><book><title>Ada</title><chapter>A</chapter><chapter>B</chapter></book></library>` | `Ada` |
| `count(/library/book/chapter)` | same XML | `2` |
| `//*[` | same XML | visible XPath parser error text |

## `/xslt-tester`

UI: fill **XLST** and **XML**. Exercise the **Format XML Output?** checkbox off and on.

| XSLT result | Format option | Exact visible output |
| --- | --- | --- |
| `<result><title>Red</title><count>2</count></result>` | off | `<result><title>Red</title><count>2</count></result>` |
| same result | on | `<result>\n    <title>\n        Red\n    </title>\n    <count>\n        2\n    </count>\n</result>` |
| `<xsl:stylesheet>` | n/a | visible validation message `Provided XSLT is not valid.` |

## `/json-to-xml`

UI: fill **Your JSON content**. There are no options or alternate output formats.

| Known input | Exact visible output |
| --- | --- |
| `{"catalog":{"_attributes":{"code":"A"},"title":{"_text":"Red"},"item":[{"_text":"one"},{"_text":"two"}]}}` | `<catalog code="A"><title>Red</title><item>one</item><item>two</item></catalog>` |
| `not JSON` | visible validation message `Provided JSON is not valid.` and empty output |

## `/xpath-memo`

This reference page has no input or selectable options. Its visible output includes the XPath example `//p[2]`.

## `/css-xpath-converter`

UI: fill **CSS selector to convert** and **XPath expression to convert**. There are no options or alternate output formats.

| Known input | Exact visible output |
| --- | --- |
| CSS `div > p` | XPath `//div/p` |
| XPath `//div/p` | CSS `div > p` |
| XPath `//*[` | visible conversion error text |

The browser checks are in `app/src/tools/lane-c/xml.e2e.spec.ts`. Newly added catalog rows remain `not-tested` until the hosted lane C browser job passes.
