# Lane C browser output catalog: camera recorder

Coverage rule: this tool counts as tested only after hosted Chromium runs the built app with fake media devices,
grants camera and microphone permissions, drives the visible UI, and asserts decoded pixels from both visible outputs.

Route: `/camera-recorder`

Fixed media input: `app/smoke/lane-c/fixtures/camera-quadrants.y4m`, 64x48 YUV4MPEG2 at 30 fps in 4:2:0 format.
It contains 12 identical frames. The grayscale quadrants use Y values 16, 64, 128, and 235 in reading order;
U and V are 128.

Chromium setup: `--use-fake-device-for-media-stream=device-count=1` and
`--use-file-for-fake-video-capture=<absolute fixture path>`. The browser context explicitly grants `camera` and
`microphone` permissions.

Device options exercised:

- Video selection: `fake_device_0`.
- No microphone selector is offered by Chromium with this fake-media setup, so there are no user-visible audio-device options to choose.
- Recording controls: start, pause, resume, and stop.

The test opens each selector and chooses every offered option. These are the complete expected lists for this
fake-device configuration.

Expected visible output: the screenshot image and recorded video frame each contain grayscale RGB values of
`(0,0,0)`, `(56,56,56)`, `(130,130,130)`, and `(255,255,255)` at the centers of the top-left, top-right,
bottom-left, and bottom-right quadrants, respectively. Allow at most 12 levels of per-channel codec and
color-conversion tolerance. The test decodes the visible `<img alt="screenshot">` and recorded `<video>` output
in-page and samples those pixels; element presence alone does not pass.

The PNG and WebM downloads are compared byte-for-byte with the visible media sources, then both outputs are deleted
through their UI actions. The recorded output is read from the visible video element backed by the page's blob URL.
The catalog entry is counted only after this browser test passes in hosted CI.
