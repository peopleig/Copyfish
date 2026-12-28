# Released baseline

Imported 28 December 2026 from the official Google update service for Copyfish
`eenjdnjldapjajjofmldgmkjaienebbj`, version **7.0.16** (CRX3, 265,348 bytes).

Download: https://clients2.google.com/service/update2/crx?response=redirect&prodversion=143.0.0.0&acceptformat=crx2%2Ccrx3&x=id%3Deenjdnjldapjajjofmldgmkjaienebbj%26uc

SHA-256: `3d4df15adfb8b150d1e33343b52a7e164caaf0ddab58dddf7f3e46dd04342f4d`.
This exactly matches the planning snapshot. This endpoint can change.

The user's origin is `git@github.com:peopleig/Copyfish.git`. Its initial HEAD
and the rechecked upstream master are `29604778163e53099050b3c7135edd8e9b06b5ee`
(6.3.7). Upstream still has only master, v0.0.2 and v3; no tags.
The baseline commit copies all 67 authored files from the released package,
excluding Google's generated `_metadata/verified_contents.json`. It preserves
README, history and older unreferenced files. It does not carry Google's signature.

Comparison ignoring CRLF/LF: 16 existing resources changed and 8 were added
(including the manifest; see the baseline commit for the exact diff). The refresh
includes XModule2's bridge/region picker, Engine 3, offscreen/clipboard support,
options navigation and dark icons/styles together. GPL v2 LICENSE matches the
repository after whitespace normalization. Bundled jQuery and crossbrowser
(MPL) notices are retained. The native helper is neither bundled nor modified.

Static inspection verifies `select_region`, `capture_desktop`, file transfer
and `OcrSpaceThird` dispatch. It does **not** verify Windows registration, capture,
cloud access under the fork ID, or the laptop layout. Those remain device tests.

Subsequent personal-fork changes use version 7.0.16.1 and a fresh public manifest
key for stable unpacked identity. Chrome-only manifests omit the store update
URL, Firefox publisher identity and legacy background scripts.
