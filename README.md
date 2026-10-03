# Tw Podcast Transcript

Beta Kirby plugin for convenient import, management, and audio sync of podcast transcripts.

## Status

This plugin currently tracks the beta release line and is prepared for Composer-based installation.
Install the latest stable release by default or explicitly require a beta version while the plugin is still pre-1.0.

## Features

- Multiline transcript format (Speaker → Timestamp → Text)
- Panel importer (TXT upload, paste, ElevenLabs TXT, DOTE JSON, ElevenLabs JSON)
- Preview with validation
- Block integration for any episode
- Audio sync with Podlove Web Player v5

## Transcript Format

Simple multiline format with blank line separators:

```
Speaker Name
MM:SS or HH:MM:SS
Transcript text content

Next Speaker
MM:SS or HH:MM:SS
More text content
```

**Rules:**

- Line 1: Speaker name
- Line 2: Timestamp (MM:SS or HH:MM:SS) – optional
- Line 3+: Text (can span multiple lines)
- Blank line: Segment separator

The importer also accepts additional transcript exports:

- ElevenLabs TXT with timestamp ranges like 00:00:00,520 --> 00:00:07,470 [Speaker]

- DOTE JSON with lines/startTime/speakerDesignation/text
- ElevenLabs JSON with segments/start_time/speaker/text

For ElevenLabs imports, the segment text is used as the paragraph content. The nested words array is ignored.

## Installation

- Unzip to `site/plugins/kirby-tw-transcript`
- Or install the latest stable release via Composer:

```bash
composer require macx/kirby-tw-transcript
```

- Or install the latest beta via Composer:

```bash
composer config repositories.kirby-tw-transcript vcs https://github.com/macx/kirby-tw-transcript
composer require macx/kirby-tw-transcript:"@beta"
```

- Or install a specific beta version:

```bash
composer require macx/kirby-tw-transcript:"0.10.0-beta.1"
```

## Quickstart

1. In Kirby Panel: Go to "Transcript Import" area
2. Upload a TXT or JSON file, or paste transcript text/JSON
3. Review preview, select target episode, import
4. Transcript saved as block and synced with player

## Frontend Asset Integration

To load the transcript styles and enable the Podlove Web Player synchronization on your website, you must include the plugin's CSS and JavaScript assets in your templates (e.g., in your header/footer snippets):

### 1. Include CSS Stylesheet (in your `<head>` or header snippet):
```php
<?= css('media/plugins/tw/transcript/tw-transcript.css') ?>
```

### 2. Include JavaScript Module and Initialize (in your footer or before `</body>`):
> [!IMPORTANT]
> The JavaScript bundle is compiled as an ES Module. To load the file and initialize the player sync, import the `initPodlovePlayers` function and call it:

```html
<script type="module">
  import { initPodlovePlayers } from '<?= url('media/plugins/tw/transcript/tw-transcript.js') ?>';
  initPodlovePlayers();
</script>
```

### Alternative: Bundler Integration (e.g. Vite / kirby-vite)

Whether installed manually or via Composer, the plugin resides in your project at `site/plugins/kirby-tw-transcript/`. You can import the assets directly from this directory into your own frontend build pipeline (e.g. using Vite or Webpack) to compile them as part of your main website bundle.

#### Import and Initialize via TypeScript (Recommended for Vite/Webpack):
Since Vite supports TypeScript natively, you can import the initialization function and styles directly in your entry script (e.g., `src/main.ts`):

```typescript
// Using relative path:
import { initPodlovePlayers } from '../site/plugins/kirby-tw-transcript/src/podlove-player.ts';
import '../site/plugins/kirby-tw-transcript/assets/tw-transcript.css';

// Or using path alias (if configured in tsconfig.json & vite.config.ts):
// import { initPodlovePlayers } from '@plugins/kirby-tw-transcript/src/podlove-player.ts';
// import '@plugins/kirby-tw-transcript/assets/tw-transcript.css';

// Initialize player synchronization
initPodlovePlayers();
```

#### Import and Initialize via Pre-compiled JS:
If you prefer not to compile the TypeScript file in your main site pipeline, you can import and call the pre-compiled JS bundle:

```javascript
import { initPodlovePlayers } from '../site/plugins/kirby-tw-transcript/assets/tw-transcript.js';
import '../site/plugins/kirby-tw-transcript/assets/tw-transcript.css';

initPodlovePlayers();
```

### Player markup and the Podlove embed script

`initPodlovePlayers()` mounts every element with `data-podlove-player` once it comes near the viewport. The Podlove Web Player script (`embed.js`) is loaded on demand at that moment — not on page load.

The plugin has **no CDN fallback**. Tell it where your (self-hosted) `embed.js` lives via `data-podlove-embed-src` on the player element:

```html
<div
  id="podlove-player-1"
  data-podlove-player
  data-podlove-embed-src="/assets/podlove/web-player/embed.js"
  data-podlove-config="…"
  data-podlove-episode="…"
></div>
```

Alternatively include `<script data-podlove-embed src="…/embed.js"></script>` yourself; an existing script tag is reused. Without either, the player is not mounted and a warning is logged to the console.

## Development

This plugin uses TypeScript for its frontend synchronization logic.

### Setup

We use Node.js and manage `pnpm` via Corepack:

1. Enable Corepack and prepare the package manager:
   ```bash
   corepack enable
   corepack prepare pnpm@latest --activate
   ```

2. Install development dependencies:
   ```bash
   pnpm install
   ```

### Scripts

- **Typecheck**: Verify TypeScript code type-safety:
  ```bash
  pnpm run typecheck
  ```

- **Build**: Bundle the TypeScript source from `src/podlove-player.ts` to `assets/tw-transcript.js`:
  ```bash
  pnpm run build
  ```

- **Watch**: Watch the source files and auto-compile on changes:
  ```bash
  pnpm run watch
  ```

## Release Flow

See [PUBLISHING.md](./PUBLISHING.md) for the exact beta, tagging, GitHub, and Composer release flow.

## License

MIT
