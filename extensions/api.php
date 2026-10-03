<?php

require_once dirname(__DIR__) . '/lib/parser.php';

$transcriptCache = static function () {
  return kirby()->cache('tw-transcript');
};

$settingsFieldName = 'twTranscriptSearchRoots';

$settingsLanguageCode = static function (): ?string {
  return kirby()->multilang() && kirby()->defaultLanguage()
    ? kirby()->defaultLanguage()->code()
    : null;
};

$pageSummary = static function ($page): array {
  $title = trim((string) $page->title()->value());
  if ($title === '') {
    $title = trim((string) $page->slug());
  }

  $parentTitles = [];
  foreach ($page->parents()->flip() as $parent) {
    $parentTitle = trim((string) $parent->title()->value());
    if ($parentTitle !== '') {
      $parentTitles[] = $parentTitle;
    }
  }

  return [
    'id' => (string) $page->id(),
    'title' => $title,
    'slug' => trim((string) $page->slug()),
    'panelUrl' => $page->panel()->url(),
    'path' => implode(' / ', array_merge($parentTitles, [$title])),
    'template' => (string) $page->intendedTemplate()->name(),
    'isLeaf' => $page->children()->published()->count() === 0,
  ];
};

$getPodcasterRootIds = static function (): array {
  $rootIds = [];

  foreach (site()->index() as $page) {
    if (strtolower(trim((string) $page->intendedTemplate()->name())) !== 'podcasterfeed') {
      continue;
    }

    $sourceField = $page->content()->get('podcasterSource');
    if ($sourceField->isEmpty()) {
      $sourceField = $page->content()->get('podcastersource');
    }

    foreach ($sourceField->toPages() as $sourcePage) {
      $rootId = trim((string) $sourcePage->id());
      if ($rootId !== '') {
        $rootIds[$rootId] = $rootId;
      }
    }
  }

  return array_values($rootIds);
};

$getConfiguredRootIds = static function () use ($transcriptCache, $settingsFieldName, $settingsLanguageCode, $getPodcasterRootIds): array {
  $podcasterRootIds = $getPodcasterRootIds();
  if ($podcasterRootIds !== []) {
    return $podcasterRootIds;
  }

  $stored = [];

  $languageCode = $settingsLanguageCode();
  $siteContent = $languageCode !== null ? site()->content($languageCode) : site()->content();
  $storedFieldValue = trim((string) $siteContent->get($settingsFieldName)->value());
  if ($storedFieldValue !== '') {
    $decoded = \Kirby\Data\Data::decode($storedFieldValue, 'yaml');
    if (is_array($decoded)) {
      $stored = ['rootIds' => $decoded];
    }
  }

  if ($stored === []) {
    $stored = $transcriptCache()->get('settings');
  }

  $default = kirby()->option('tw.transcript.searchRoots', []);

  $rootIds = is_array($stored) && isset($stored['rootIds']) && is_array($stored['rootIds'])
    ? $stored['rootIds']
    : (is_array($default) ? $default : []);

  $normalized = [];
  foreach ($rootIds as $rootId) {
    $rootId = trim((string) $rootId);
    if ($rootId !== '') {
      $normalized[$rootId] = $rootId;
    }
  }

  return array_values($normalized);
};

$resolveRootPages = static function (array $rootIds): array {
  $pages = [];

  foreach ($rootIds as $rootId) {
    $page = kirby()->page($rootId);
    if ($page) {
      $pages[$page->id()] = $page;
    }
  }

  return array_values($pages);
};

$collectSearchScopePages = static function (array $rootIds) use ($resolveRootPages): array {
  if ($rootIds === []) {
    $pages = [];
    foreach (site()->index()->published() as $page) {
      $pages[$page->id()] = $page;
    }

    return array_values($pages);
  }

  $pages = [];

  foreach ($resolveRootPages($rootIds) as $rootPage) {
    if ($rootPage->isPublished()) {
      $pages[$rootPage->id()] = $rootPage;
    }

    foreach ($rootPage->index()->published() as $page) {
      $pages[$page->id()] = $page;
    }
  }

  return array_values($pages);
};

$collectTargetPages = static function (array $rootIds) use ($collectSearchScopePages): array {
  $pages = $collectSearchScopePages($rootIds);

  $episodePages = array_values(array_filter($pages, static function ($page): bool {
    return strtolower(trim((string) $page->intendedTemplate()->name())) === 'episode';
  }));

  if ($episodePages !== []) {
    return $episodePages;
  }

  return array_values(array_filter($pages, static function ($page): bool {
    return $page->children()->published()->count() === 0;
  }));
};

$targetPageData = static function ($page) use ($pageSummary): array {
  $pageId = (string) $page->id();
  $slug = trim((string) $page->slug());
  $dateTimestamp = 0;
  $dateField = $page->content()->get('Date');
  if ($dateField->isNotEmpty()) {
    $dateTimestamp = (int) ($dateField->toDate() ?? 0);
  }
  if ($dateTimestamp <= 0) {
    $dateTimestamp = (int) $page->modified();
  }

  $parentSlug = (string) $page->parent()->slug();
  $seasonNumber = null;
  $seasonHaystack = $pageId . ' ' . $parentSlug;
  if (preg_match('/(?:^|[\/_\-\s])[sp]0*(\d+)(?:$|[\/_\-\s])/i', $seasonHaystack, $seasonMatch) === 1) {
    $seasonNumber = (int) $seasonMatch[1];
  } elseif (preg_match('/(?:staffel|phase)[\-_\s]*0*(\d+)/i', $seasonHaystack, $seasonMatch) === 1) {
    $seasonNumber = (int) $seasonMatch[1];
  }

  if ($seasonNumber !== null && $seasonNumber < 1) {
    $seasonNumber = null;
  }

  $episodeNumberRaw = trim((string) $page->content()->get('Podcasterepisode')->value());
  if ($episodeNumberRaw === '') {
    $episodeNumberRaw = trim((string) $page->content()->get('podcasterepisode')->value());
  }

  $totalEpisodeNumberRaw = trim((string) $page->content()->get('Podcasterepisodetotal')->value());
  if ($totalEpisodeNumberRaw === '') {
    $totalEpisodeNumberRaw = trim((string) $page->content()->get('podcasterepisodetotal')->value());
  }

  $episodeNumber = null;
  if ($episodeNumberRaw !== '' && ctype_digit($episodeNumberRaw)) {
    $episodeNumber = (int) $episodeNumberRaw;
  } elseif (preg_match('/tw\s*(\d+)/i', $slug, $episodeMatch) === 1) {
    $episodeNumber = (int) $episodeMatch[1];
  } elseif (preg_match('/(?:^|[_-])(\d{1,4})(?:[_-]|$)/', $slug, $episodeMatch) === 1) {
    $episodeNumber = (int) $episodeMatch[1];
  }

  $totalEpisodeNumber = null;
  if ($totalEpisodeNumberRaw !== '' && ctype_digit($totalEpisodeNumberRaw)) {
    $totalEpisodeNumber = (int) $totalEpisodeNumberRaw;
  }

  $blockField = (string) $page->content()->get('blocks')->value();
  $blocks = $blockField !== '' ? json_decode($blockField, true) : [];
  $hasTranscriptBlock = false;

  if (is_array($blocks)) {
    foreach ($blocks as $block) {
      $type = strtolower(trim((string) ($block['type'] ?? '')));
      if ($type === 'tw-transcript') {
        $hasTranscriptBlock = true;
        break;
      }
    }
  }

  return $pageSummary($page) + [
    'seasonNumber' => $seasonNumber,
    'episodeNumber' => $episodeNumber,
    'totalEpisodeNumber' => $totalEpisodeNumber,
    'sortTimestamp' => $dateTimestamp,
    'hasTranscriptBlock' => $hasTranscriptBlock,
  ];
};

$importAction = function () {
  $request = kirby()->request();
  $files = $request->files();
  $uploadedFile = $files->get('file');
  $data = $request->data();
  $body = $request->body();

  $transcript = null;

  // Get transcript from file upload or POST body
  if (
    is_array($uploadedFile) &&
    !empty($uploadedFile['tmp_name']) &&
    is_uploaded_file($uploadedFile['tmp_name'])
  ) {
    $transcript = file_get_contents($uploadedFile['tmp_name']);
  } elseif (is_array($data) && !empty($data['transcript']) && is_string($data['transcript'])) {
    $transcript = $data['transcript'];
  } elseif (!empty($body)) {
    if (is_string($body)) {
      $decoded = json_decode($body, true);
      if (
        is_array($decoded) &&
        !empty($decoded['transcript']) &&
        is_string($decoded['transcript'])
      ) {
        $transcript = $decoded['transcript'];
      } else {
        $transcript = $body;
      }
    }
  }

  if (empty($transcript)) {
    return [
      'status' => 'error',
      'message' => 'No transcript provided (file upload or text paste required)',
    ];
  }

  $normalizeJsonTimestamp = static function (string|int|float|null $value): string {
    if (is_numeric($value)) {
      $totalSeconds = max(0, (int) floor((float) $value));
      $hours = intdiv($totalSeconds, 3600);
      $minutes = intdiv($totalSeconds % 3600, 60);
      $seconds = $totalSeconds % 60;

      if ($hours > 0) {
        return sprintf('%d:%02d:%02d', $hours, $minutes, $seconds);
      }

      return sprintf('%02d:%02d', $minutes, $seconds);
    }

    $value = trim((string) $value);
    if ($value === '') {
      return '';
    }

    if (preg_match('/^(\d{1,2}):(\d{2}):(\d{2})(?:[,.]\d+)?$/', $value, $match) === 1) {
      $hours = (int) $match[1];
      $minutes = (int) $match[2];
      $seconds = (int) $match[3];

      if ($hours > 0) {
        return sprintf('%d:%02d:%02d', $hours, $minutes, $seconds);
      }

      return sprintf('%02d:%02d', $minutes, $seconds);
    }

    if (preg_match('/^(\d{1,2}):(\d{2})(?:[,.]\d+)?$/', $value, $match) === 1) {
      return sprintf('%02d:%02d', (int) $match[1], (int) $match[2]);
    }

    return '';
  };

  $segments = [];

  // Accept DOTE transcript JSON line format:
  // { "lines": [{ "startTime": "00:00:00,001", "speakerDesignation": "...", "text": "..." }] }
  $decodedTranscript = json_decode(trim((string) $transcript), true);
  if (
    is_array($decodedTranscript) &&
    isset($decodedTranscript['lines']) &&
    is_array($decodedTranscript['lines'])
  ) {
    foreach ($decodedTranscript['lines'] as $line) {
      if (!is_array($line)) {
        continue;
      }

      $speaker = trim((string) ($line['speakerDesignation'] ?? ($line['speaker'] ?? '')));
      $timestamp = $normalizeJsonTimestamp(
        (string) ($line['startTime'] ?? ($line['startTie'] ?? '')),
      );
      $text = trim((string) ($line['text'] ?? ''));

      if ($text === '') {
        continue;
      }

      $segments[] = [
        'speaker' => $speaker,
        'timestamp' => $timestamp,
        'text' => $text,
      ];
    }
  } elseif (
    is_array($decodedTranscript) &&
    isset($decodedTranscript['segments']) &&
    is_array($decodedTranscript['segments'])
  ) {
    foreach ($decodedTranscript['segments'] as $segment) {
      if (!is_array($segment)) {
        continue;
      }

      $speakerData = $segment['speaker'] ?? null;
      $speaker = '';

      if (is_array($speakerData)) {
        $speaker = trim((string) ($speakerData['name'] ?? ($speakerData['id'] ?? '')));
      } elseif (is_string($speakerData) || is_numeric($speakerData)) {
        $speaker = trim((string) $speakerData);
      }

      $timestamp = $normalizeJsonTimestamp($segment['start_time'] ?? ($segment['startTime'] ?? null));
      $text = trim((string) ($segment['text'] ?? ''));

      if ($text === '') {
        continue;
      }

      $segments[] = [
        'speaker' => $speaker,
        'timestamp' => $timestamp,
        'text' => $text,
      ];
    }
  }

  if (empty($segments)) {
    // Parse transcript using the Parser class
    // Expects format: Speaker\nTimestamp\nText\n\n (multiline, blank-line separated)
    $parser = new \Tw\Transcript\Parser();
    $segments = $parser->parse($transcript);
  }

  if (empty($segments)) {
    return [
      'status' => 'error',
      'message' =>
        'No valid transcript segments found. Use either text format (Speaker\nTimestamp\nText), ElevenLabs TXT with timestamp ranges, DOTE JSON with lines/startTime/speakerDesignation/text, or ElevenLabs JSON with segments/start_time/speaker/text.',
    ];
  }

  return [
    'status' => 'ok',
    'segments' => $segments,
    'count' => count($segments),
    'previewUrl' => kirby()->url('api') . '/tw-transcript/import',
  ];
};

$episodeOverviewAction = function () use (
  $transcriptCache,
  $getConfiguredRootIds,
  $resolveRootPages,
  $collectTargetPages,
  $targetPageData,
  $pageSummary,
) {
  if (!kirby()->user()) {
    return ['status' => 'error', 'message' => 'Unauthorized'];
  }

  $query = trim((string) kirby()->request()->get('q', ''));
  $rootIds = $getConfiguredRootIds();
  $cacheKey = 'overview:' . md5(json_encode([$rootIds, mb_strtolower($query)]));
  $cached = $transcriptCache()->get($cacheKey);

  if (is_array($cached) === true) {
    return $cached;
  }

  $episodeMatches = [];

  foreach ($collectTargetPages($rootIds) as $episode) {
    $episodeData = $targetPageData($episode);
    $episodeId = (string) ($episodeData['id'] ?? '');
    $title = trim((string) ($episodeData['title'] ?? ''));
    $slug = trim((string) ($episodeData['slug'] ?? ''));
    $episodeNumber = $episodeData['episodeNumber'] ?? null;

    if ($query !== '') {
      $matches =
        mb_stripos($title, $query) !== false ||
        mb_stripos($slug, $query) !== false ||
        mb_stripos($episodeId, $query) !== false ||
        ($episodeNumber !== null && mb_stripos((string) $episodeNumber, $query) !== false);

      if ($matches === false) {
        continue;
      }
    }

    $episodeMatches[] = $episodeData;
  }

  usort($episodeMatches, static function (array $a, array $b): int {
    $timestampA = (int) ($a['sortTimestamp'] ?? 0);
    $timestampB = (int) ($b['sortTimestamp'] ?? 0);

    if ($timestampA === $timestampB) {
      return strcmp((string) ($b['id'] ?? ''), (string) ($a['id'] ?? ''));
    }

    return $timestampB <=> $timestampA;
  });
  $response = [
    'status' => 'ok',
    'episodes' => $episodeMatches,
    'roots' => array_map($pageSummary, $resolveRootPages($rootIds)),
  ];

  $transcriptCache()->set($cacheKey, $response, 300);

  return $response;
};

$pageSearchAction = function () use ($transcriptCache, $pageSummary) {
  if (!kirby()->user()) {
    return ['status' => 'error', 'message' => 'Unauthorized'];
  }

  $query = trim((string) kirby()->request()->get('q', ''));
  $cacheKey = 'page-search:' . md5(mb_strtolower($query));
  $cached = $transcriptCache()->get($cacheKey);

  if (is_array($cached)) {
    return $cached;
  }

  $pages = [];

  foreach (site()->index()->published() as $page) {
    $summary = $pageSummary($page);
    $haystack = mb_strtolower(
      implode(' ', [$summary['title'], $summary['slug'], $summary['id'], $summary['path']])
    );

    if ($query !== '' && mb_stripos($haystack, mb_strtolower($query)) === false) {
      continue;
    }

    $pages[] = $summary;
  }

  usort($pages, static function (array $a, array $b): int {
    return strcmp((string) ($a['path'] ?? ''), (string) ($b['path'] ?? ''));
  });

  if ($query === '') {
    $pages = array_slice($pages, 0, 40);
  } else {
    $pages = array_slice($pages, 0, 60);
  }

  $response = [
    'status' => 'ok',
    'pages' => $pages,
  ];

  $transcriptCache()->set($cacheKey, $response, 300);

  return $response;
};

$settingsGetAction = function () use ($getConfiguredRootIds, $resolveRootPages, $pageSummary, $getPodcasterRootIds) {
  if (!kirby()->user()) {
    return ['status' => 'error', 'message' => 'Unauthorized'];
  }

  $podcasterRootIds = $getPodcasterRootIds();
  $rootIds = $getConfiguredRootIds();

  return [
    'status' => 'ok',
    'source' => $podcasterRootIds !== [] ? 'podcaster' : 'manual',
    'rootIds' => $rootIds,
    'roots' => array_map($pageSummary, $resolveRootPages($rootIds)),
  ];
};

$settingsSaveAction = function () use ($transcriptCache, $pageSummary, $settingsFieldName, $settingsLanguageCode, $getPodcasterRootIds, $resolveRootPages) {
  if (!kirby()->user()) {
    return ['status' => 'error', 'message' => 'Unauthorized'];
  }

  $podcasterRootIds = $getPodcasterRootIds();
  if ($podcasterRootIds !== []) {
    return [
      'status' => 'ok',
      'source' => 'podcaster',
      'rootIds' => $podcasterRootIds,
      'roots' => array_map($pageSummary, $resolveRootPages($podcasterRootIds)),
    ];
  }

  $data = kirby()->request()->data();
  $rootIds = is_array($data) && isset($data['rootIds']) && is_array($data['rootIds'])
    ? $data['rootIds']
    : [];

  $normalized = [];
  $roots = [];

  foreach ($rootIds as $rootId) {
    $rootId = trim((string) $rootId);
    if ($rootId === '' || isset($normalized[$rootId])) {
      continue;
    }

    $page = kirby()->page($rootId);
    if (!$page) {
      continue;
    }

    $normalized[$rootId] = $rootId;
    $roots[] = $pageSummary($page);
  }

  kirby()->impersonate('kirby', function () use ($normalized, $settingsFieldName, $settingsLanguageCode) {
    $languageCode = $settingsLanguageCode();

    site()->update([
      $settingsFieldName => \Kirby\Data\Data::encode(array_values($normalized), 'yaml'),
    ], $languageCode, false);
  });

  $transcriptCache()->set('settings', ['rootIds' => array_values($normalized)]);
  $transcriptCache()->flush();
  $transcriptCache()->set('settings', ['rootIds' => array_values($normalized)]);

  return [
    'status' => 'ok',
    'rootIds' => array_values($normalized),
    'roots' => $roots,
  ];
};

$insertAction = function () {
  if (!kirby()->user()) {
    return ['status' => 'error', 'message' => 'Unauthorized'];
  }

  $request = kirby()->request();
  $data = $request->data();
  $pageId = is_array($data) ? $data['pageId'] ?? '' : '';
  $segments = is_array($data) ? $data['segments'] ?? [] : [];

  if (empty($pageId) || !is_array($segments) || count($segments) === 0) {
    return ['status' => 'error', 'message' => 'Missing pageId or segments'];
  }

  $episode = kirby()->page($pageId);

  if (!$episode) {
    return ['status' => 'error', 'message' => 'Episode not found'];
  }

  // Build the new transcript block value. initialState (open/closed) keeps
  // the blueprint default and stays freely editable in the Panel afterwards
  // — editors choose it per episode, it's not decided automatically here.
  $newBlock = [
    'type' => 'tw-transcript',
    'id' => \Kirby\Toolkit\Str::uuid(),
    'isHidden' => false,
    'content' => [
      'headline' => 'Transkript',
      'segments' => $segments,
    ],
  ];

  // Write to changes version so the editor still needs to save manually in Panel
  kirby()->impersonate('kirby', function () use ($episode, $newBlock) {
    $language = \Kirby\Cms\Language::ensure('current');
    $changes = $episode->version('changes');
    $latest = $episode->version('latest');

    $source = $changes->exists($language) ? $changes : $latest;
    $content = $source->content($language)->toArray();

    $existingRaw = $content['blocks'] ?? '';
    $blocks = $existingRaw ? json_decode($existingRaw, true) : [];
    if (!is_array($blocks)) {
      $blocks = [];
    }

    // Transcript goes first so it isn't buried below existing show notes.
    array_unshift($blocks, $newBlock);
    $content['blocks'] = json_encode($blocks);

    $changes->save($content, $language);
  });

  return [
    'status' => 'ok',
    'message' => 'Block als ungespeicherte Aenderung eingefuegt',
    'panelUrl' => $episode->panel()->url(),
  ];
};

return [
  'routes' => [
    [
      'pattern' => 'tw-transcript/import',
      'method' => 'POST',
      'action' => $importAction,
    ],
    [
      'pattern' => 'tw-transcript/episodes',
      'method' => 'GET',
      'action' => $episodeOverviewAction,
    ],
    [
      'pattern' => 'tw-transcript/overview',
      'method' => 'GET',
      'action' => $episodeOverviewAction,
    ],
    [
      'pattern' => 'tw-transcript/insert',
      'method' => 'POST',
      'action' => $insertAction,
    ],
    [
      'pattern' => 'tw-transcript/page-search',
      'method' => 'GET',
      'action' => $pageSearchAction,
    ],
    [
      'pattern' => 'tw-transcript/settings',
      'method' => 'GET',
      'action' => $settingsGetAction,
    ],
    [
      'pattern' => 'tw-transcript/settings',
      'method' => 'POST',
      'action' => $settingsSaveAction,
    ],

    [
      'pattern' => 'transcript/import',
      'method' => 'POST',
      'action' => $importAction,
    ],
    [
      'pattern' => 'transcript/episodes',
      'method' => 'GET',
      'action' => $episodeOverviewAction,
    ],
    [
      'pattern' => 'transcript/insert',
      'method' => 'POST',
      'action' => $insertAction,
    ],
    [
      'pattern' => 'transcript/page-search',
      'method' => 'GET',
      'action' => $pageSearchAction,
    ],
    [
      'pattern' => 'transcript/settings',
      'method' => 'GET',
      'action' => $settingsGetAction,
    ],
    [
      'pattern' => 'transcript/settings',
      'method' => 'POST',
      'action' => $settingsSaveAction,
    ],
  ],
];
