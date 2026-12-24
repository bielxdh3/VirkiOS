# Lane C Text Tool E2E Catalog

| Route | Visible UI input and action | Options to exercise | Exact expected visible output |
| --- | --- | --- | --- |
| `/rot13` | Textbox **Plain or encoded text**; button **Apply ROT13**; output textbox **Result**. | None. | Input `Hello, World! 123` => `Uryyb, Jbeyq! 123`. |
| `/check-leap-years` | Textbox **Years, one per line**; button **Check**; output textbox **Result**. | None. | Input `1900\n2000\n2024\n2023\n20x` => `1900 is not a leap year.\n2000 is a leap year.\n2024 is a leap year.\n2023 is not a leap year.\n20x: Invalid year`. |
| `/repeat-text` | Textbox **Text to repeat**; button **Repeat**; output textbox **Repeated text**. | **How many times** defaults to `5`; **Separator** defaults to empty. Exercise both defaults, a count of `3` with separator `\n`, and the oversized count error. | Input `ha` with defaults => `hahahahaha`. Input `ha`, count `3`, separator `\n` => `ha\nha\nha`. Count `4294967296` with input `x` => visible lines `What happened: The result would be too large.` and `What to do: Ask for fewer copies or use a shorter text.` |
| `/reverse-text` | Textbox **Text to reverse**; button **Reverse**; output textbox **Reversed text**. | **Reverse each line separately** defaults on; **Skip empty lines** defaults off; **Trim spaces from the start and end of each line** defaults off. Exercise defaults and each toggle on. | Input ` ab \n\n cd ` with defaults => ` ba \n\n dc `. Input `ab\ncd` with **Reverse each line separately** off => `dc\nba`. Input `ab\n\ncd` with **Skip empty lines** on => `ba\ndc`. Input ` ab \n cd ` with **Trim spaces from the start and end of each line** on => `ba\ndc`. |
| `/number-generator` | No input textbox; button **Generate numbers**; output textbox **Generated numbers**. | **Start at** defaults to `1`; **Add at each step** defaults to `1`; **How many numbers** defaults to `10`; **Separator** defaults to `\n`. Exercise defaults, all four custom values, and zero count. | Defaults => `1\n2\n3\n4\n5\n6\n7\n8\n9\n10`. Start `2`, step `3`, count `4`, separator `, ` => `2, 5, 8, 11`. Count `0` => empty output. |
| `/text-to-binary` | Textbox `text-to-binary-input`; output textbox `text-to-binary-output`. | UTF-8 text to binary and binary to text. | `it-tools` => `01101001 01110100 00101101 01110100 01101111 01101111 01101100 01110011`. That binary input => `it-tools`. |
| `/text-to-unicode` | Text and Unicode input/output textboxes. | All eight visible encodings, with **Skip Ascii characters** both on and off. | Exact `A😀` output for both settings, plus round-trip decoding for each encoding. See the format matrix below. |
| `/numeronym-generator` | Textbox `word-input`; output textbox `numeronym`. | Default live conversion; short-word behavior. | `internationalization` => `i18n`. `abc` => `abc`. |
| `/extract-text-from-html` | HTML input; visible content output. | Default extraction. | `<p>Paste your HTML in the input form on the left</p>` => `Paste your HTML in the input form on the left`. |
| `/text-to-nato-alphabet` | Text input, language selector, digits and punctuation pronunciation checkboxes. | All 27 language and country entries; International and France; each pronunciation option independently and together. | Input `A1!` produces exact default and option-specific outputs. France plus punctuation pronunciation produces `ANATOLE (digit 1) {punctuation ! => point d'exclamation}`. |

### Text to Unicode exact format matrix

Input for every case: `A😀`. Each encoded value must decode back to the same text through the visible Unicode-to-text controls.

| Encoding | Skip Ascii characters on | Skip Ascii characters off |
| --- | --- | --- |
| HTML decimal | `A&#128512;` | `&#65;&#128512;` |
| HTML hexadecimal | `A&#x1f600;` | `&#x41;&#x1f600;` |
| U+ notation | `A U+1f600` | `U+00041 U+1f600` |
| antiuni | `A\u1f600` | `\u41\u1f600` |
| CSS | `A\01f600` | `\000041\01f600` |
| Python | `A\U0001f600` | `\x41\U0001f600` |
| JavaScript | `A\u{1f600}` | `\u0041\u{1f600}` |
| UTF-16 | `A\ud83d\ude00` | `\u0041\ud83d\ude00` |
