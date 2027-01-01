# Lane A file tool contracts

## Scope and test rules

Lane A is the main app catalog in `app/src/tools/*/index.ts` whose tool accepts a primary file. The catalog has 109 entries on the starting `origin/main` commit. The `/pdf`, `/omni`, and other sub-app routes are outside this list.

The suite will use small synthetic fixtures with known content. It will parse the result and assert the contract below; a preview, a status change, a filename, or a completed download alone is not evidence.

For every catalog option, tests exercise all values of `select` and `segmented` controls, both states of booleans, absent and present secondary files, and the minimum, default, and maximum of numeric controls. Text, color, time, and advanced options receive valid boundary and changed-value cases. Every output format is parsed. Each tool also receives malformed content with an otherwise accepted extension and must show a clear localized error without offering a result.

Fixture sources will use the `lane-a-` prefix. The image fixture has distinct marked pixels and transparency; audio fixtures have known speech or signal and silence; video fixtures have known frames, timing, and an audio track; document and data fixtures contain literal marker text, values, and records. No user data or third-party media is used.

## Expected result by tool

### Audio (19)

| Tool | Expected parsed result |
| --- | --- |
| `audio-channels` | Requested channel layout; downmix samples equal the expected channel average and swap mode reverses left/right samples. |
| `audio-converter` | Every offered format decodes to the fixture signal and duration, with the requested codec/container. |
| `audio-loop` | The requested repeat count is present in the decoded samples and duration scales by that count. |
| `audio-metadata` | Written title, artist, album, year, and cover are readable; strip removes tags while preserving decoded audio. |
| `audio-speed` | Every output format decodes to the selected duration ratio while preserving the fixture's pitch. |
| `audio-trim` | Each format contains only the selected time interval, with matching start/end samples and duration. |
| `auto-subtitles` | SRT and VTT parse to timed cues containing the known spoken words for each model and language option. |
| `extract-audio` | AAC, MP3, and WAV contain the source video's audio signal and expected duration. |
| `fade-audio` | Decoded samples start and end at the selected fade levels and retain the expected mid-clip signal. |
| `merge-audio` | Every format contains both input signals in order and has the expected combined duration. |
| `noise-reduction` | Each strength lowers fixture noise by its documented amount while retaining the known signal. |
| `normalize-audio` | Parsed output loudness matches the selected LUFS target and sample rate is preserved. |
| `pitch-shift` | The decoded dominant frequency changes by `2^(semitones/12)` and duration is preserved. |
| `reverse-audio` | Decoded samples match the input sample order reversed. |
| `ringtone-maker` | Each offered format contains the requested segment, with the selected fade behavior and duration. |
| `silence-removal` | Qualifying silence is removed; both signal sections remain in order and below-threshold short gaps remain. |
| `split-audio` | Every output segment parses to its expected interval; concatenated segments reconstruct the input duration and order. |
| `volume-adjust` | Parsed sample amplitude matches the selected dB or percent multiplier while retaining format. |
| `waveform-image` | PNG dimensions match the selected size and parsed waveform pixels follow the known signal/silence intervals and color. |

### Converters, data, and development (5)

| Tool | Expected parsed result |
| --- | --- |
| `pandoc-converter` | Every offered source/output format pair parses back to the same marker text and structure; standalone and wrapping options change only their documented envelope/layout. |
| `csv-merge` | Parsed CSV contains all input records and both same-named columns, with header mode reflected exactly. |
| `csv-split` | Every output CSV parses to the expected row groups, preserves quoted newlines, and uses the selected header behavior. |
| `vcf-to-csv` | Output BOM and parsed CSV contain the exact fixture contact fields, including multiple values and accents. |
| `model-3d-converter` | Each offered 3D format parses to one triangle with the fixture's three vertices and one face. |

### Images (43)

| Tool | Expected parsed result |
| --- | --- |
| `adjust-colors` | Pixel channels match each selected adjustment/effect; neutral settings preserve the input pixels and alpha. |
| `beautify-screenshot` | Parsed PNG dimensions, gradient endpoints, padding, corners, and shadow match the chosen options. |
| `blur-faces` | The known face region changes according to each effect/strength while pixels outside the detected region remain unchanged. |
| `circle-crop` | Output mask, bounds, corner/border pixels, and requested dimensions match the selected shape and crop. |
| `color-blindness-simulator` | Each of the seven modes produces the expected transformed RGB values and preserves alpha. |
| `color-palette` | Both text formats list the exact fixture colors and pixel shares, limited to the selected count. |
| `content-aware-resize` | Parsed dimensions equal the target; the marked feature stays intact while only the requested seam count is removed. |
| `djvu-converter` | PDF and PNG variants have the selected DPI/page dimensions and contain the expected rendered marker pixels. |
| `duotone` | Black, midpoint, and white fixture pixels map to the selected shadow/highlight interpolation with alpha preserved. |
| `edit-image-metadata` | Parsed EXIF fields equal entered values; GPS is removed only when selected and decoded image pixels are unchanged. |
| `find-duplicate-images` | Parsed duplicate groups contain the two equivalent fixtures and exclude the distinct image at each threshold. |
| `image-border` | Output dimensions grow by twice the border width and border pixels use the selected color/radius/shadow. |
| `image-change-colors` | Matching pixels change to the target color/transparency and non-matching pixels remain exact. |
| `image-collage` | Parsed output grid dimensions, cell order, gaps, background, fit, and corners match the selected options. |
| `image-compose` | Overlay pixels appear at the selected location, scale, opacity, and blend mode; uncovered pixels remain exact. |
| `image-compress` | Every output format decodes to the expected dimensions and image; quality/size controls change encoding without losing the marker. |
| `image-enhancement` | Each level/white-balance combination produces the expected channel values at the selected intensity. |
| `image-histogram` | Parsed channel bins equal hand-counted fixture pixel totals and exclude fully transparent pixels. |
| `image-opacity` | Parsed alpha/color values match solid and gradient modes, both background modes, direction, type, and area. |
| `image-pad` | Output dimensions and aspect ratio match the selected mode; original pixels stay aligned over the expected background. |
| `image-rotate` | Each preset/custom angle places the four marked pixels in the expected order and dimensions. |
| `image-to-pdf-pages` | PDF page count, media box, and marked image placement match each paper format and unit conversion. |
| `image-transparent` | Pixels within tolerance become transparent; pixels outside tolerance retain their exact RGBA values. |
| `image-upscale` | Output dimensions match the selected target/model and the marked feature remains present in parsed pixels. |
| `image-vignette` | Center and corner pixels match the selected strength, radius, softness, roundness, and center. |
| `jxl-converter` | Every format parses to the original dimensions; lossless output preserves RGBA pixels and lossy quality stays within the stated tolerance. |
| `lqip-placeholder` | Output format, width, aspect ratio, and decoded low-resolution pixels match the requested placeholder settings. |
| `magick-converter` | Every offered format decodes to the original dimensions and marker colors within that format's lossless/lossy tolerance. |
| `meme-generator` | Parsed raster has the exact configured top/bottom caption placement, font size, colors, and outline. |
| `noise-removal` | The selected method/settings remove the isolated speck and preserve the known straight edge and untouched pixels. |
| `object-eraser` | The selected mask bounds are respected; pixels outside the marked object remain exact and the object region is inpainted. |
| `optimize-for-web` | Every offered format parses to dimensions within both limits, retains the marker, and honors the quality setting without enlargement. |
| `passport-photo` | Parsed dimensions match size/DPI; the known subject crop and selected background color match the requested head proportion. |
| `pixelate-image` | Each selected area/block size equals the hand-computed block averages and preserves pixels outside that area. |
| `red-eye-removal` | Synthetic red pupils become dark while adjacent skin and pixels beyond the eye region remain unchanged. |
| `replace-background` | Subject pixels are retained; color, blur, and image modes produce the selected background in the marked region. |
| `sharpen-image` | Parsed edge pixels match both sharpening methods, amount/radius/threshold/strength, and kernel size. |
| `smart-crop` | Output dimensions match the requested ratio/width and the crop contains the fixture's marked high-detail subject. |
| `sprite-sheet` | PNG cell positions and CSS/metadata coordinates match the source order, selected columns, padding, and background. |
| `stitch-images` | Parsed dimensions and pixel positions match direction, resizing, alignment, gap, and background. |
| `text-overlay` | Raster glyph pixels appear at the configured text, position, wrapping, font, color, and background box; other pixels remain unchanged. |
| `transparency-fixer` | Parsed fringe alpha/color values match the selected defringe amount while solid pixels remain unchanged. |
| `vips-converter` | Every offered format decodes to the expected dimensions and marker pixels within its lossless/lossy tolerance. |

### Documents and text (8)

| Tool | Expected parsed result |
| --- | --- |
| `docx-to-markdown` | Markdown and HTML contain the exact heading, emphasis, list, link, and marker text from the DOCX fixture. |
| `pdf-to-markdown` | Parsed Markdown matches the PDF fixture's title, paragraphs, and list structure exactly. |
| `to-epub` | EPUB package, chapter XHTML, metadata, and marker text parse correctly for each chapter/heading option. |
| `to-markdown` | Markdown text and paragraph/list boundaries match the known document text and layout. |
| `pdf-to-epub` | EPUB metadata and one chapter per source page parse to the original page text in order. |
| `postscript-converter` | PDF and PNG variants parse to the expected bounding box/page size and marker drawing at every DPI. |
| `svg-to-pdf` | Parsed PDF dimensions and text/vector marker match fit/A4 page options; remote resources are absent. |
| `text-files-merge` | Output text equals the fixture inputs joined by each separator choice, including filename and no-separator modes. |

### Video and animated image (32)

| Tool | Expected parsed result |
| --- | --- |
| `aspect-pad` | Frame dimensions match every target ratio; the original frame and selected padding color are preserved. |
| `blur-pad` | Output frame keeps the sharp source layer centered over the expected blurred fill for each ratio/strength. |
| `burn-subtitles` | Parsed frame at the cue time contains the configured caption at the selected font size; other frames remain unchanged. |
| `change-fps` | Parsed frame rate equals the selected FPS, duration is preserved, and the source audio samples remain present. |
| `convert-subtitles` | Every output format parses to the same cue text/timing; encoding options preserve accented fixture text. |
| `embed-subtitles` | Parsed container has the subtitle track, language tag, and exact cue text/timing in each supported container. |
| `extract-subtitles` | Each selected track/format parses to the expected cue text and timecodes. |
| `gif-speed` | Parsed GIF frame count and per-frame delay scale by the selected speed. |
| `gif-tools` | Resize, crop, and trim outputs parse to the selected dimensions, frame interval, and marked pixels. |
| `gif-webp-converter` | GIF/WebP outputs parse to the expected frames, loop count, size, quality, and color pixels. |
| `images-to-gif` | Output frames equal the input images in order with the selected FPS/delay. |
| `images-to-video` | Parsed frames, resolution, FPS, duration, order, and optional fades match the selected settings. |
| `merge-video` | Output frame sequence and audio intervals equal the input clips concatenated in order. |
| `mute-video` | Parsed video frames/duration match input and the output has no audio stream. |
| `remove-gif-background` | Every frame has transparent background pixels and retains the foreground pixels and timing. |
| `reverse-video` | Parsed frame order and audio samples are reversed; missing input audio stays absent. |
| `stabilize-video` | Parsed output keeps the marked subject inside the frame and reduces measured frame-to-frame displacement at each strength. |
| `video-add-audio` | Replace/mix, loop, volume, and timing modes produce the expected audio intervals while preserving video frames. |
| `video-color` | Parsed frame RGB values match brightness, contrast, saturation, and gamma, including clamped boundaries. |
| `video-compress` | Output dimensions equal selected width, duration/audio remain intact, and decoded frame content stays within quality tolerance. |
| `video-crop` | Parsed output dimensions and marked crop pixels match the selected fractional crop, clamped to even bounds. |
| `video-flip` | Horizontal/vertical options place asymmetric marker pixels in the expected mirrored positions. |
| `video-loop` | Parsed frame sequence repeats the selected number of times with expected duration and audio. |
| `video-loudnorm` | Measured output loudness matches the target; decoded video frames are unchanged and silent input errors clearly. |
| `video-metadata` | Parsed streams retain frame/audio content and duration while tags and chapters are removed. |
| `video-resize` | Every preset/custom mode parses to exact even dimensions and preserves aspect ratio when selected. |
| `video-rotate` | Each rotation places asymmetric marker pixels in expected positions and swaps dimensions when needed. |
| `video-speed` | Parsed duration changes by the selected speed and expected audio/video samples remain in order. |
| `video-to-gif` | Every quality/range option parses to expected GIF frames, palette colors, timing, and duration. |
| `video-to-webp` | Parsed animated WebP dimensions, frame rate, quality, loop count, and marker pixels match options. |
| `video-trim` | Parsed frame/audio interval begins and ends at the selected timestamps with expected duration. |
| `watermark-video` | Text/image watermark pixels match each mode, position, opacity, size, and color while source frame remains intact. |

### Web-facing file tools (2)

| Tool | Expected parsed result |
| --- | --- |
| `font-converter` | TTF, WOFF, and WOFF2 parse to the same font name and glyph set as the synthetic font fixture. |
| `html-render` | PNG/PDF outputs parse to the fixture's expected text, dimensions, and color blocks; remote CSS/image URLs are not loaded. |

## Initial state

This file is the committed Lane A inventory. The expected results above are acceptance targets, not test results. No tool is counted as tested until CI has executed its output assertions; failing and blocked cases remain visible in the final totals.
