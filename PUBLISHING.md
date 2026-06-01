# Publishing Guide

This plugin is prepared as a beta Kirby plugin that can be consumed either directly from GitHub via Composer VCS or later from Packagist.

## Package Identity

- Composer package: `macx/kirby-tw-transcript`
- Kirby plugin name: `tw/transcript`

## Installation Targets

- Stable release: `composer require macx/kirby-tw-transcript`
- Latest beta: `composer require macx/kirby-tw-transcript:"@beta"`
- Specific beta: `composer require macx/kirby-tw-transcript:"0.10.0-beta.1"`

## Current Distribution Path

Use tagged releases as the source of truth. During beta, Composer can consume the repository directly via VCS.

```bash
composer config repositories.kirby-tw-transcript vcs https://github.com/macx/kirby-tw-transcript
composer require macx/kirby-tw-transcript:"@beta"
```

## Planned Public Release Path

When the beta is stable enough:

1. Update `CHANGELOG.md` with the next version entry.
2. Merge the change into `main`.
3. Tag the plugin repository with the release version.
4. Push the tag to GitHub.
5. Publish or update the package on Packagist.
6. Update the website repository to require the released tag or semver range.

## Release Rules

- Do not release the website before the plugin tag exists.
- Publish beta builds as proper tags such as `0.10.0-beta.1`.
- Let stable releases and beta releases be resolved from tags instead of branch aliases.
- Use the changelog as the human-readable source for what changed between tags.

## Website Integration

The website should only reference the plugin through Composer or a local symlink during development.
The production deployment should never depend on an untagged plugin revision.
