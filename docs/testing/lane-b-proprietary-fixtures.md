# Lane B proprietary document fixtures

The five binary fixtures in `app/scripts/fixtures/lane-b/` come from Apache Tika's test resources at commit `547ce4af36acac6006c4112351d575ead0a45595`. The source repository is licensed under Apache-2.0. The hashes below identify the exact files used by the browser suite.

All source paths are relative to `tika-parsers/tika-parsers-standard/`.

| Local fixture | Apache Tika source path | Size | SHA-256 | Expected PDF text |
| --- | --- | ---: | --- | --- |
| `pages-iwork09.pages` | `tika-parsers-standard-modules/tika-parser-apple-module/src/test/resources/test-documents/testPages.pages` | 134152 | `a276a2784a9ce6ea4aba7fe2cbfd555fe2edecf4db7dbe1f0998c803a150f446` | `Sample pages document` |
| `wordperfect6.wpd` | `tika-parsers-standard-modules/tika-parser-miscoffice-module/src/test/resources/test-documents/testWordPerfect.wpd` | 2074 | `45ec5771e60fc55c07f398ddec80e9463f3cd7b80bfadacf93743dcfcef866e7` | `AND FURTHER` |
| `works3.wps` | `tika-parsers-standard-integration-tests/src/test/resources/test-documents/testWORKSWordProcessor3.0.wps` | 3072 | `e0c2954f7fe0eab1b07b7a67cc0ae85616e44af009b8e8fc4a60585fc0b9f8b5` | `This is an example document made with Microsoft Works Word Processor 7.0` |
| `publisher.pub` | `tika-parsers-standard-modules/tika-parser-microsoft-module/src/test/resources/test-documents/testPUBLISHER.pub` | 65536 | `472650abb4a499ccd6d86f0fbea4afa060e76788402dc3df45fa82eb9ca5a100` | `0123456789` and `abcdef` |
| `visio.vsd` | `tika-parsers-standard-modules/tika-parser-microsoft-module/src/test/resources/test-documents/testVISIO.vsd` | 45568 | `31de63a4d06b699c2f4b64d66efd8c2e6e91ebcfb88f72dd2556026f8ce3807e` | `Some random text, on a page` |

The Publisher fixture's author metadata was replaced with a generic test author using a same-length byte replacement. Its tested page text markers remain unchanged.
