# Changelog

All notable changes to the Tw Podcast Transcript plugin will be documented in this file.

## [Unreleased]

## [0.10.0-beta.4] - 2026-10-03

### Changed

- Podlove `embed.js` is loaded on demand when a player comes near the viewport; its URL is read from `data-podlove-embed-src` (or an existing `<script data-podlove-embed>`). Removed the hard-coded `cdn.podlove.org` fallback (no third-party request).
- Import places the transcript block first, before existing show notes.
- Season detection also accepts `p`/`phase` prefixes; season label in the Panel uses `P`, German wording „Phase“.
- „Details-Element“ setting renamed to „Anzeige beim Laden“ (Aufgeklappt/Zugeklappt).
- Player poster image gets a subtle outline and shadow.

## [0.10.0-beta.3]

### Added

- Support for ElevenLabs JSON transcript imports using segments/start_time/speaker/text.
- Support for ElevenLabs TXT transcript imports using timestamp ranges and inline speaker names.

### Changed

- Prepared the plugin for Composer distribution with beta release metadata.
- Aligned the public install instructions to the GitHub repository and beta branch alias.
- Added release workflow guidance for GitHub and Composer publishing.

## [1.0.0] - 2026-05-25

### Added

- Initial plugin release with transcript block (blueprint, snippet, CSS)
- Panel area for transcript import (TXT upload or paste)
- Transcript parser with timestamp and speaker extraction
- API endpoints for import, parsing, and preview
- Support for global speaker display in single-speaker transcripts
- Timestamp button sync with Podlove Web Player v5
- Glitch guard for false jumps during seek operations
- Full audio sync logic with manual seek detection

### Changed

- Extracted transcript block from main technikwuerze plugin
- Consolidated transcript/audio sync logic into dedicated plugin
- Updated block rendering to use English labels where applicable

### Fixed

- Redundant speaker names in single-speaker transcripts (global display option)
- False jump to end of track on manual segment seek

## Migration Notes

See [MIGRATION.md](./MIGRATION.md) for integration instructions.

---

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
