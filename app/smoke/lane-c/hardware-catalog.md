# Lane C browser output catalog: hardware

Coverage rule: only a hosted Chromium E2E run against the built app that uses the actual UI and asserts the user-visible result counts as tested.

| Route | Known UI input | Options exercised | Exact expected result |
| --- | --- | --- | --- |
| `/keyboard-tester` | Press physical `a` through Playwright's keyboard input after opening the route. | Layout: QWERTY, AZERTY, DVORAK, COLEMAK. Size: Full Size (100%), TKL (80%), 60% Compact. Reset. | The `KeyA` key displays `A`, `Q`, `A`, `A` for the four layouts respectively. The page reports `KeyA` as tested in green after the keypress. The visible keyboard contains 104, 87, and 61 key buttons for Full Size, TKL, and 60% Compact. Reset removes the tested state from `KeyA`. |

The catalog entry is tested only when `app/src/tools/lane-c/hardware.e2e.spec.ts` passes in hosted CI.
