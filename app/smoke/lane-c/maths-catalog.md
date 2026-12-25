# Lane C Maths browser coverage

The Playwright cases in `app/src/tools/lane-c/maths.e2e.spec.ts` drive the built app through Chromium UI controls. Coverage is authored and awaits hosted CI; local tests and browser automation were not run.

## `/arithmetic-sequence`

- Inputs: First term `3`, common difference `4`, number of terms `4`, separator `\n`.
- Action: click **Generate sequence**.
- Visible output (**Generated sequence**): `3\n7\n11\n15` (four lines: `3`, `7`, `11`, `15`).
- This exercises each number option and the separator option.

## `/binary-calculator`

Each case selects the shown format for A and B, enters the values, selects the operation, and asserts all five result text fields plus the 32 visible bitmask tags. The binary field and bitmask contain the same 32 bits. An invalid decimal A input shows `Number is invalid` and no result fields.

| Operation | A input | B input | Signed decimal | Unsigned decimal | Binary | Hexadecimal | Octal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A AND B | Decimal `5` | Hexadecimal `0x3` | `1` | `1` | `0b00000000000000000000000000000001` | `0x1` | `0o1` |
| A OR B | Hexadecimal `0x5` | Hexadecimal `0x3` | `7` | `7` | `0b00000000000000000000000000000111` | `0x7` | `0o7` |
| A XOR B | Octal `0o5` | Octal `0o3` | `6` | `6` | `0b00000000000000000000000000000110` | `0x6` | `0o6` |
| A << B (Left Shift) | Binary `0b101` | Binary `1` | `10` | `10` | `0b00000000000000000000000000001010` | `0xA` | `0o12` |
| A >> B (Right Shift) | Decimal `5` | Decimal `1` | `2` | `2` | `0b00000000000000000000000000000010` | `0x2` | `0o2` |
| NOT A | Decimal `-1` | Decimal (disabled for unary operation) | `0` | `0` | `0b00000000000000000000000000000000` | `0x0` | `0o0` |

Input formats exercised: Decimal, Hexadecimal, Octal, and Binary for both inputs. Operations exercised: AND, OR, XOR, NOT, left shift, and right shift.

## `/fraction-decimal-converter`

- Fraction to decimal: enter `3/16`; test every decimal-place value from 0 through 8. Exact **Decimal Inches** / **Millimeters** values are `0` / `5`, `0.2` / `4.8`, `0.19` / `4.76`, `0.188` / `4.762`, `0.1875` / `4.7625`, `0.18750` / `4.76250`, `0.187500` / `4.762500`, `0.1875000` / `4.7625000`, and `0.18750000` / `4.76250000`.
- Decimal to fraction: enter `0.3` inches and select each fraction resolution. The visible fraction is `5/16` at `1/16` and `1/32`, and `19/64` at `1/64` and `1/128`; decimal inches stays `0.3000` and millimeters stays `7.6200`.
- Unit option: choose Millimeters and enter `25.4`; visible fraction is `1`, decimal inches is `1.0000`, and millimeters is `25.4000`.
- This exercises both modes, both units, every fraction resolution, and every supported decimal precision from 0 to 8 places.

## `/math-evaluator`

- Input: `2 * sqrt(49) + 1`.
- Visible result: `15`.
- The input updates the displayed result live; there is no run button or selectable option.

## `/math-formats-converter`

| Source format | Target format | Input | Exact visible converted expression |
| --- | --- | --- | --- |
| AsciiMath | AsciiMath | `x+1` | `x+1` |
| Latex | Latex | `x` | `x` |
| MathML | MathML | `<math><mi>x</mi></math>` | `<math><mi>x</mi></math>` |
| Html | Html | `<span>x</span>` | `<span>x</span>` |
| OOML | OOML | `<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>` | `<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>` |
| Latex | AsciiMath | `x` | `x` |
| Latex | Typst | `x` | `x` |

Source choices exercised: AsciiMath, Latex, MathML, Html, and OOML. Target choices exercised: AsciiMath, Latex, MathML, Html, OOML, and Typst. The source-equals-target rows verify the exact content returned for each selected format; the final two rows also exercise conversion through the browser-loaded converter.

## `/number-to-words`

Input: `123` and `7` on separate lines; click **Spell out** after each option change.

| All uppercase | Use “and” | Exact visible output (**In words**) |
| --- | --- | --- |
| Off | On (default) | `One Hundred And Twenty Three\nSeven` |
| Off | Off | `One Hundred Twenty Three\nSeven` |
| On | On | `ONE HUNDRED AND TWENTY THREE\nSEVEN` |

## `/sum-numbers`

- Select **Automatically**, enter `The 2 cats have 4 and 7 kittens`, click **Sum**: visible output `13`.
- Select **By separator**, set separator to `;`, enter `2;4;7`, click **Sum**: visible output `13`.
- Turn **Show the running sum** on and click **Sum**: visible output has lines `2`, `6`, `13` and the exact textarea value `2\n6\n13\n`.
- This exercises both extraction modes, the separator, and the running-sum toggle.

## `/tip-calculator`

Inputs: bill amount `100`, five people. Click every quick tip button.

| Quick tip | Tip amount | Total bill | Amount per person |
| --- | --- | --- | --- |
| `10%` | `10` | `110` | `22` |
| `15%` | `15` | `115` | `23` |
| `18%` | `18` | `118` | `23.6` |
| `20%` | `20` | `120` | `24` |
| `25%` | `25` | `125` | `25` |

## `/trigo-viewer`

- Inputs: equation `sin(x)`, domain minimum `0`, maximum `90` degrees.
- Action: click **Reset Zoom**.
- Visible output: a green plotted curve rises from the zero baseline at the left of the selected domain to the upper-right plot area at 90 degrees (sine value `1`). The browser test samples the rendered canvas pixels in those plot regions, so it checks the displayed curve content rather than only the canvas element.
