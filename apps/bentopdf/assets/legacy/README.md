Third-party assets used by the Virki legacy Office converters (WPD, WPS, PUB, VSD):

- libwpd.mjs / libwpd.wasm: extracted from `@file-viewer/renderer-wordperfect@3.4.5`
  (`dist/libwpd.mjs`, `dist/libwpd.wasm`, Apache-2.0 wrapper; libwpd 0.10.3 and
  librevenge 0.0.6 under MPL-2.0). License texts and provenance are in `libwpd-licenses/`.
- `@christophervr/ole2@1.5.0` (Apache-2.0) is installed at Docker build time and used for
  Publisher (2002+) and Visio (version 11) parsing plus the CFB stream reader for Works.
  License texts are in `ole2/`.