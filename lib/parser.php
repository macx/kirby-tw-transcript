<?php
/**
 * Transcript TXT parser for Tw Podcast Transcript plugin
 *
 * Parses plain text transcripts into structured segments for Kirby blocks.
 * Supports timestamp normalization and speaker extraction.
 *
 * @author Technikwürze
 * @license MIT
 */

namespace Tw\Transcript;

class Parser
{
    /**
     * Match ElevenLabs TXT timestamps like 00:00:00,520 --> 00:00:07,470 [Speaker].
     */
    private const ELEVENLABS_TXT_PATTERN = '/^(\d{1,2}:\d{2}:\d{2})(?:[,.]\d+)?\s+-->\s+(\d{1,2}:\d{2}:\d{2})(?:[,.]\d+)?(?:\s+\[(.*?)\])?$/';

    /**
     * Parse a plain text transcript into an array of segments.
     *
     * Supports multiline format:
     * Speaker
     * Timestamp (MM:SS or HH:MM:SS)
     * Text (can be multiple lines)
     * [blank line]
     *
     * @param string $txt The raw transcript text
     * @return array<int, array{speaker: string, timestamp: string, text: string}>
     */
    public static function parse(string $txt): array
    {
        $txt = trim($txt);

        if ($txt === '') {
            return [];
        }

        $elevenLabsSegments = static::parseElevenLabsTxt($txt);
        if ($elevenLabsSegments !== []) {
            return $elevenLabsSegments;
        }

        $segments = [];
        $lines = preg_split('/\r?\n/', $txt);

        $i = 0;
        while ($i < count($lines)) {
            $speaker = trim($lines[$i] ?? '');
            $i++;

            // Skip empty lines
            if ($speaker === '') {
                $i++;
                continue;
            }

            // Get timestamp (next line)
            $timestamp = trim($lines[$i] ?? '');
            $i++;

            // Validate timestamp format (MM:SS or HH:MM:SS)
            if (!preg_match('/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/', $timestamp)) {
                // If next line is not a valid timestamp, treat it as text continuation
                $textLines = [$timestamp];
                $timestamp = '';

                // Collect remaining text until blank line
                while ($i < count($lines)) {
                    $line = trim($lines[$i] ?? '');
                    if ($line === '') {
                        $i++;
                        break;
                    }
                    $textLines[] = $line;
                    $i++;
                }

                $text = implode("\n", $textLines);
            } else {
                // Collect text lines until blank line or EOF
                $textLines = [];
                while ($i < count($lines)) {
                    $line = trim($lines[$i] ?? '');
                    if ($line === '') {
                        $i++;
                        break;
                    }
                    $textLines[] = $line;
                    $i++;
                }

                $text = implode("\n", $textLines);
            }

            // Only add if we have speaker and text
            if ($speaker !== '' && $text !== '') {
                $segments[] = [
                    'speaker' => $speaker,
                    'timestamp' => $timestamp,
                    'text' => $text,
                ];
            }
        }

        return $segments;
    }

    /**
     * Parse ElevenLabs TXT blocks with a timestamp range in the first line.
     *
     * @return array<int, array{speaker: string, timestamp: string, text: string}>
     */
    private static function parseElevenLabsTxt(string $txt): array
    {
        $segments = [];
        $blocks = preg_split('/\R{2,}/', $txt);

        foreach ($blocks as $block) {
            $block = trim((string) $block);
            if ($block === '') {
                continue;
            }

            $lines = preg_split('/\r?\n/', $block);
            $header = trim((string) ($lines[0] ?? ''));

            if (preg_match(self::ELEVENLABS_TXT_PATTERN, $header, $matches) !== 1) {
                return [];
            }

            $textLines = array_slice($lines, 1);
            $textLines = array_map(static fn(string $line): string => trim($line), $textLines);
            $text = trim(implode("\n", array_filter($textLines, static fn(string $line): bool => $line !== '')));

            if ($text === '') {
                continue;
            }

            $segments[] = [
                'speaker' => trim((string) ($matches[3] ?? '')),
                'timestamp' => static::normalizeTimestamp($matches[1]),
                'text' => $text,
            ];
        }

        return $segments;
    }

    private static function normalizeTimestamp(string $timestamp): string
    {
        if (preg_match('/^(\d{1,2}):(\d{2}):(\d{2})$/', trim($timestamp), $matches) !== 1) {
            return '';
        }

        $hours = (int) $matches[1];
        $minutes = (int) $matches[2];
        $seconds = (int) $matches[3];

        if ($hours > 0) {
            return sprintf('%d:%02d:%02d', $hours, $minutes, $seconds);
        }

        return sprintf('%02d:%02d', $minutes, $seconds);
    }
}
