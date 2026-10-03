const twTranscriptFallback = (value, text) => {
  if (typeof value === 'string' && value.trim() !== '') {
    return value.trim();
  }
  return text;
};

const twTranscriptStructureCount = (value) => {
  if (Array.isArray(value)) {
    return value.length;
  }
  return 0;
};

const twTranscriptToBool = (value) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value === 1;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return ['1', 'true', 'yes', 'ja', 'on'].includes(normalized);
  }

  return false;
};

const twTranscriptTimestampToSeconds = (value) => {
  if (typeof value !== 'string') {
    return 0;
  }

  const timestamp = value.trim();
  if (timestamp === '') {
    return 0;
  }

  const parts = timestamp.split(':').map((part) => Number.parseInt(part, 10));

  if (parts.some((part) => Number.isNaN(part) || part < 0)) {
    return 0;
  }

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }

  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  return 0;
};

const twTranscriptFormatDuration = (seconds) => {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(total / 60);
  const restSeconds = total % 60;

  return `${String(minutes).padStart(2, '0')}:${String(restSeconds).padStart(2, '0')}`;
};

const twTranscriptHideRepeatedSpeakers = (content) => {
  const nextValue = content?.hiderepeatedspeakersuntilchange;
  if (nextValue !== undefined) {
    return twTranscriptToBool(nextValue);
  }

  return twTranscriptToBool(content?.repeatspeakerpersegment);
};

const twTranscriptEpisodeDisplayTitle = (episode) => {
  return String(episode?.title ?? '').trim();
};

const twTranscriptPageMeta = (page) => {
  const seasonNumber = Number.isInteger(page?.seasonNumber)
    ? page.seasonNumber
    : Number.parseInt(String(page?.seasonNumber ?? ''), 10);
  const episodeNumber = Number.isInteger(page?.episodeNumber)
    ? page.episodeNumber
    : Number.parseInt(String(page?.episodeNumber ?? ''), 10);
  const totalEpisodeNumber = Number.isInteger(page?.totalEpisodeNumber)
    ? page.totalEpisodeNumber
    : Number.parseInt(String(page?.totalEpisodeNumber ?? ''), 10);

  const parts = [];

  if (Number.isInteger(seasonNumber) && seasonNumber > 0) {
    parts.push(`P${seasonNumber}`);
  }

  if (Number.isInteger(episodeNumber) && episodeNumber > 0) {
    parts.push(`E${episodeNumber}`);
  }

  if (Number.isInteger(totalEpisodeNumber) && totalEpisodeNumber > 0) {
    parts.push(`#${totalEpisodeNumber}`);
  }

  return parts.join(' · ');
};

const twTranscriptEscapeHtml = (value) => {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
};

const twTranscriptText = (vm, key, fallback, replacements = null) => {
  const translated = replacements ? vm?.$t?.(key, replacements) : vm?.$t?.(key);

  if (typeof translated === 'string' && translated !== '' && translated !== key) {
    return translated;
  }

  if (replacements && fallback) {
    return twTranscriptInterpolate(fallback, replacements);
  }

  return fallback;
};

const twTranscriptInterpolate = (template, replacements = {}) => {
  return Object.entries(replacements).reduce((result, [key, value]) => {
    return result.replaceAll(`{{ ${key} }}`, String(value));
  }, template);
};

const twTranscriptIconMarkup = (type, title, modifier) => {
  const safeTitle = twTranscriptEscapeHtml(title);
  const safeType = twTranscriptEscapeHtml(type);
  const safeModifier = twTranscriptEscapeHtml(modifier);

  return `<span class="tw-transcript-status-icon tw-transcript-status-icon--${safeModifier}" title="${safeTitle}" aria-label="${safeTitle}"><svg class="k-icon" data-type="${safeType}" aria-hidden="true"><use xlink:href="#icon-${safeType}"></use></svg></span>`;
};

const twTranscriptPreviewBlock = {
  name: 'tw-transcript',
  computed: {
    kicker() {
      return twTranscriptText(this, 'tw.transcript.preview.kicker', 'Transcript');
    },
    title() {
      return twTranscriptFallback(this.content.headline, this.kicker);
    },
    count() {
      return twTranscriptStructureCount(this.content.segments);
    },
    speakersCount() {
      const segments = Array.isArray(this.content.segments) ? this.content.segments : [];
      const speakers = new Set();

      for (const segment of segments) {
        const speaker = typeof segment?.speaker === 'string' ? segment.speaker.trim() : '';
        if (speaker !== '') {
          speakers.add(speaker);
        }
      }

      return speakers.size;
    },
    duration() {
      const segments = Array.isArray(this.content.segments) ? this.content.segments : [];
      let maxSeconds = 0;

      for (const segment of segments) {
        const current = twTranscriptTimestampToSeconds(String(segment?.timestamp ?? ''));
        if (current > maxSeconds) {
          maxSeconds = current;
        }
      }

      return twTranscriptFormatDuration(maxSeconds);
    },
    repeatSpeakerLabel() {
      return twTranscriptHideRepeatedSpeakers(this.content)
        ? twTranscriptText(this, 'tw.transcript.preview.repeat.yes', 'Yes')
        : twTranscriptText(this, 'tw.transcript.preview.repeat.no', 'No');
    },
    isOpenLabel() {
      return twTranscriptToBool(this.content.initialstate)
        ? twTranscriptText(this, 'tw.transcript.preview.isopen.yes', 'Yes')
        : twTranscriptText(this, 'tw.transcript.preview.isopen.no', 'No');
    },
    segmentsLabel() {
      return twTranscriptText(this, 'tw.transcript.preview.segments', '{{ count }} segments', {
        count: this.count,
      });
    },
    speakersLabel() {
      return twTranscriptText(this, 'tw.transcript.preview.speakers', '{{ count }} speakers', {
        count: this.speakersCount,
      });
    },
    durationLabel() {
      return twTranscriptText(this, 'tw.transcript.preview.duration', 'Length: {{ duration }}', {
        duration: this.duration,
      });
    },
    repeatLabel() {
      return twTranscriptText(this, 'tw.transcript.preview.repeat', 'Hide repeated speakers', {
        value: this.repeatSpeakerLabel,
      });
    },
    openLabel() {
      return twTranscriptText(this, 'tw.transcript.preview.isopen', 'Details block: {{ value }}', {
        value: this.isOpenLabel,
      });
    },
    repeatIcon() {
      return twTranscriptHideRepeatedSpeakers(this.content) ? 'check' : 'cancel';
    },
    repeatIconClass() {
      return twTranscriptHideRepeatedSpeakers(this.content)
        ? 'tw-transcript-preview__summary-icon--positive'
        : 'tw-transcript-preview__summary-icon--negative';
    },
    openIcon() {
      return twTranscriptToBool(this.content.initialstate) ? 'check' : 'cancel';
    },
    openIconClass() {
      return twTranscriptToBool(this.content.initialstate)
        ? 'tw-transcript-preview__summary-icon--positive'
        : 'tw-transcript-preview__summary-icon--negative';
    },
  },
  template: `
    <div class="tw-transcript-preview">
      <p class="tw-transcript-preview__kicker">{{ kicker }}</p>
      <h3 class="tw-transcript-preview__title">{{ title }}</h3>
      <div class="tw-transcript-preview__summary-grid">
        <div class="tw-transcript-preview__summary-card">
          <p class="tw-transcript-preview__summary-value">
            <k-icon type="text" class="tw-transcript-preview__summary-icon" />
            <span>{{ segmentsLabel }}</span>
          </p>
        </div>
        <div class="tw-transcript-preview__summary-card">
          <p class="tw-transcript-preview__summary-value">
            <k-icon type="users" class="tw-transcript-preview__summary-icon" />
            <span>{{ speakersLabel }}</span>
          </p>
        </div>
        <div class="tw-transcript-preview__summary-card">
          <p class="tw-transcript-preview__summary-value">
            <k-icon type="clock" class="tw-transcript-preview__summary-icon" />
            <span>{{ durationLabel }}</span>
          </p>
        </div>
        <div class="tw-transcript-preview__summary-card">
          <p class="tw-transcript-preview__summary-value" style="justify-content: space-between;">
            <span>{{ openLabel }}</span>
            <k-icon :type="openIcon" :class="['tw-transcript-preview__summary-icon', openIconClass]" />
          </p>
          <p class="tw-transcript-preview__summary-value" style="justify-content: space-between; margin-top: 0.25rem;">
            <span>{{ repeatLabel }}</span>
            <k-icon :type="repeatIcon" :class="['tw-transcript-preview__summary-icon', repeatIconClass]" />
          </p>
        </div>
      </div>
    </div>
  `,
};

const twTranscriptImporterView = {
  props: {
    tab: {
      type: String,
      default: 'importer',
    },
    tabs: {
      type: Array,
      default: () => [],
    },
  },
  data() {
    return {
      transcript: '',
      segments: [],
      loading: false,
      inserting: false,
      error: '',
      success: '',
      insertSuccess: '',
      insertError: '',
      insertPanelUrl: '',
      fileName: '',
      episodeQuery: '',
      episodes: [],
      episodesLoading: false,
      episodeSearchTimer: null,
      episodeSearchRequest: 0,
      selectedEpisodeId: '',
      selectedEpisodeLabel: '',
      selectedEpisodeMeta: '',
    };
  },
  computed: {
    hasSegments() {
      return this.segments.length > 0;
    },
    visibleEpisodes() {
      return this.episodes.slice(0, 5);
    },
    previewSegments() {
      return this.segments.slice(0, 4);
    },
  },
  methods: {
    clearState() {
      this.error = '';
      this.success = '';
      this.insertSuccess = '';
      this.insertError = '';
      this.insertPanelUrl = '';
    },
    clearAll() {
      if (this.episodeSearchTimer) {
        clearTimeout(this.episodeSearchTimer);
        this.episodeSearchTimer = null;
      }

      this.transcript = '';
      this.segments = [];
      this.episodes = [];
      this.selectedEpisodeId = '';
      this.selectedEpisodeLabel = '';
      this.selectedEpisodeMeta = '';
      this.episodeQuery = '';
      this.fileName = '';
      this.clearState();
    },
    async loadTranscriptFile(file) {
      this.clearState();

      if (!file) {
        return;
      }

      try {
        this.transcript = await file.text();
        this.fileName = typeof file.name === 'string' ? file.name : '';
      } catch (_error) {
        this.fileName = '';
        this.error = twTranscriptText(this, 'tw.transcript.error.readFile', 'Could not read file.');
      }
    },
    async parseTranscript() {
      this.clearState();

      if (this.transcript.trim() === '') {
        this.error = twTranscriptText(
          this,
          'tw.transcript.error.noTranscript',
          'Please paste a transcript or load a file first.',
        );
        return;
      }

      this.loading = true;

      try {
        const result = await this.$api.post('tw-transcript/import', {
          transcript: this.transcript,
        });

        if (!result || result.status !== 'ok') {
          throw new Error(
            result?.message || twTranscriptText(this, 'tw.transcript.error.importFailed', 'Import failed.'),
          );
        }

        this.segments = Array.isArray(result.segments) ? result.segments : [];
        this.success = twTranscriptText(this, 'tw.transcript.success.detected', '{{ count }} segments detected.', {
          count: this.segments.length,
        });
        await this.searchEpisodes();
      } catch (error) {
        this.error = error?.message || twTranscriptText(this, 'tw.transcript.error.importFailed', 'Import failed.');
        this.segments = [];
      } finally {
        this.loading = false;
      }
    },
    async onFileChange(event) {
      const file = event?.target?.files?.[0];
      await this.loadTranscriptFile(file);

      event.target.value = '';
    },
    async onDropFiles(files) {
      const file = files?.[0] ?? null;
      await this.loadTranscriptFile(file);
    },
    pickTranscriptFile() {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.txt,.json,text/plain,application/json';
      input.addEventListener(
        'change',
        async (event) => {
          await this.onFileChange(event);
        },
        { once: true },
      );
      input.click();
    },
    queueEpisodeSearch() {
      if (this.episodeSearchTimer) {
        clearTimeout(this.episodeSearchTimer);
      }

      this.episodeSearchTimer = setTimeout(() => {
        this.searchEpisodes();
      }, 180);
    },
    async searchEpisodes() {
      if (this.episodeSearchTimer) {
        clearTimeout(this.episodeSearchTimer);
        this.episodeSearchTimer = null;
      }

      const requestId = ++this.episodeSearchRequest;
      this.episodesLoading = true;

      try {
        const result = await this.$api.get(`tw-transcript/episodes?q=${encodeURIComponent(this.episodeQuery)}`);

        if (requestId !== this.episodeSearchRequest) {
          return;
        }

        this.episodes = Array.isArray(result?.episodes) ? result.episodes : [];
      } catch (_err) {
        if (requestId !== this.episodeSearchRequest) {
          return;
        }

        this.episodes = [];
      } finally {
        if (requestId === this.episodeSearchRequest) {
          this.episodesLoading = false;
        }
      }
    },
    selectEpisode(episodeId) {
      const normalizedEpisodeId = String(episodeId ?? '').trim();
      const episode = this.episodes.find((entry) => String(entry?.id ?? '').trim() === normalizedEpisodeId);

      this.selectedEpisodeId = normalizedEpisodeId;
      this.selectedEpisodeLabel = episode ? this.episodeTitle(episode) : '';
      this.selectedEpisodeMeta = episode ? this.episodeMeta(episode) : '';
      this.episodeQuery = '';
      this.episodes = [];
      this.insertError = '';
    },
    clearSelectedEpisode() {
      this.selectedEpisodeId = '';
      this.selectedEpisodeLabel = '';
      this.selectedEpisodeMeta = '';
      this.insertError = '';
    },
    episodeTitle(episode) {
      return twTranscriptEpisodeDisplayTitle(episode);
    },
    episodeMeta(episode) {
      return twTranscriptPageMeta(episode);
    },
    async insertBlock() {
      this.insertError = '';
      this.insertSuccess = '';

      if (!this.selectedEpisodeId) {
        this.insertError = twTranscriptText(this, 'tw.transcript.error.selectEpisode', 'Please select an episode.');
        return;
      }

      if (this.segments.length === 0) {
        this.insertError = twTranscriptText(this, 'tw.transcript.error.noSegments', 'No segments available to insert.');
        return;
      }

      this.inserting = true;

      try {
        const result = await this.$api.post('tw-transcript/insert', {
          pageId: this.selectedEpisodeId,
          segments: this.segments,
        });

        if (!result || result.status !== 'ok') {
          throw new Error(
            result?.message || twTranscriptText(this, 'tw.transcript.error.insertFailed', 'Insert failed.'),
          );
        }

        this.insertSuccess = twTranscriptText(
          this,
          'tw.transcript.success.inserted',
          'Block inserted into the episode successfully.',
        );
        this.insertPanelUrl = typeof result?.panelUrl === 'string' ? result.panelUrl : '';
        this.segments = [];
        this.episodes = [];
        this.selectedEpisodeId = '';
        this.selectedEpisodeLabel = '';
        this.selectedEpisodeMeta = '';
        this.episodeQuery = '';
        this.fileName = '';
        this.transcript = '';
        this.success = '';
        this.insertError = '';
      } catch (error) {
        this.insertError =
          error?.message || twTranscriptText(this, 'tw.transcript.error.insertFailed', 'Insert failed.');
      } finally {
        this.inserting = false;
      }
    },
  },
  template: `
    <k-panel-inside class="tw-transcript-importer-view">
      <k-view>
        <k-header>{{ $t('tw.transcript.area.title') }}</k-header>
        <k-tabs :tab="tab" :tabs="tabs" />

        <k-grid variant="fields" class="k-sections">
          <k-column width="1/2">
            <k-section :headline="$t('tw.transcript.section.importFile')">
              <k-text class="tw-transcript-message-box">
                {{ $t('tw.transcript.info.importer') }}
              </k-text>

              <k-field>
                <k-dropzone @drop="onDropFiles">
                  <k-empty
                    class="tw-transcript-dropzone"
                    icon="upload"
                    layout="cards"
                    @click="pickTranscriptFile"
                  >
                    {{ fileName || $t('tw.transcript.placeholder.file') }}
                  </k-empty>
                </k-dropzone>
              </k-field>

              <k-box theme="info" class="tw-transcript-message-box">
                <strong>{{ $t('tw.transcript.field.supportedFormats') }}</strong>
                {{ $t('tw.transcript.info.supportedFormats') }}
              </k-box>

              <k-box v-if="fileName" theme="info" class="tw-transcript-message-box">
                {{ $t('tw.transcript.message.fileLoaded', { fileName }) }}
              </k-box>
            </k-section>

            <k-section :headline="$t('tw.transcript.section.transcript')">
              <k-field class="tw-transcript-importer-textarea" input="tw-transcript-importer-textarea-input">
                <div class="k-input" data-type="textarea">
                  <div class="k-input-element">
                    <div class="k-textarea-input" data-size="medium">
                      <div class="k-textarea-input-wrapper">
                        <textarea
                          id="tw-transcript-importer-textarea-input"
                          class="k-textarea-input-native"
                          data-font="monospace"
                          spellcheck="false"
                          :placeholder="$t('tw.transcript.placeholder.transcript')"
                          :value="transcript"
                          @input="transcript = $event.target.value"
                        ></textarea>
                      </div>
                    </div>
                  </div>
                </div>
              </k-field>

              <k-button-group class="tw-transcript-actions">
                <k-button icon="check" variant="filled" :disabled="loading" @click="parseTranscript">
                  {{ loading ? $t('tw.transcript.action.checking') : $t('tw.transcript.action.generatePreview') }}
                </k-button>
                <k-button icon="refresh" variant="filled" :disabled="loading" @click="clearAll">
                  {{ $t('tw.transcript.action.reset') }}
                </k-button>
              </k-button-group>
            </k-section>
          </k-column>

          <k-column width="1/2">
            <k-section :headline="$t('tw.transcript.section.preview')">
              <k-box v-if="insertSuccess" theme="positive" class="tw-transcript-message-box">
                {{ insertSuccess }}
              </k-box>

              <k-box v-if="error" theme="negative" class="tw-transcript-message-box">
                {{ error }}
              </k-box>

              <k-box v-if="success" theme="positive" class="tw-transcript-message-box">
                {{ success }}
              </k-box>

              <k-empty v-if="hasSegments === false" icon="text">
                {{ $t('tw.transcript.message.previewEmpty') }}
              </k-empty>

              <ol v-else class="tw-transcript-preview-list">
                <li v-for="(segment, index) in previewSegments" :key="index" class="tw-transcript-preview-list__item">
                  <div class="tw-transcript-preview-list__meta">
                    <strong>{{ segment.speaker || $t('tw.transcript.speaker.unknown') }}</strong>
                    <span v-if="segment.timestamp">{{ segment.timestamp }}</span>
                  </div>
                  <p class="tw-transcript-preview-list__text">{{ segment.text }}</p>
                </li>
              </ol>

              <p v-if="segments.length > previewSegments.length" class="tw-transcript-preview-list__more">
                {{ $t('tw.transcript.message.previewMore', { count: segments.length - previewSegments.length }) }}
              </p>
            </k-section>

            <k-section v-if="hasSegments" :headline="$t('tw.transcript.section.insert')">
              <div class="tw-transcript-episode-picker">
                <k-input
                  type="search"
                  icon="search"
                  :value="episodeQuery"
                  :placeholder="$t('tw.transcript.placeholder.episodePicker')"
                  @input="episodeQuery = $event; queueEpisodeSearch()"
                />
              </div>

              <k-text v-if="episodesLoading" class="tw-transcript-message-box">
                {{ $t('tw.transcript.message.searching') }}
              </k-text>

              <div
                v-if="episodeQuery.trim() !== '' && visibleEpisodes.length > 0"
                class="tw-transcript-picker-list"
              >
                <button
                  v-for="episode in visibleEpisodes"
                  :key="episode.id"
                  type="button"
                  class="tw-transcript-picker-list__item"
                  @click="selectEpisode(episode.id)"
                >
                  <span class="tw-transcript-picker-list__title">{{ episodeTitle(episode) }}</span>
                  <span v-if="episodeMeta(episode)" class="tw-transcript-picker-list__meta">{{ episodeMeta(episode) }}</span>
                </button>
              </div>

              <k-empty v-else-if="episodeQuery.trim() !== '' && !episodesLoading" icon="search">
                {{ $t('tw.transcript.message.episodePickerEmpty') }}
              </k-empty>

              <div v-if="selectedEpisodeId" class="tw-transcript-selected-list">
                <div class="tw-transcript-selected-list__item">
                  <div class="tw-transcript-selected-list__content">
                    <strong>{{ selectedEpisodeLabel }}</strong>
                    <span v-if="selectedEpisodeMeta">{{ selectedEpisodeMeta }}</span>
                  </div>
                  <k-button icon="remove" size="sm" variant="filled" @click="clearSelectedEpisode">
                    {{ $t('tw.transcript.action.removeSelection') }}
                  </k-button>
                </div>
              </div>

              <k-box v-if="insertError" theme="negative" class="tw-transcript-message-box">
                {{ insertError }}
              </k-box>

              <k-button-group class="tw-transcript-actions">
                <k-button
                  icon="add"
                  variant="filled"
                  :disabled="inserting || !selectedEpisodeId"
                  @click="insertBlock"
                >
                  {{ inserting ? $t('tw.transcript.action.inserting') : $t('tw.transcript.action.insert') }}
                </k-button>

                <k-button
                  v-if="insertPanelUrl"
                  icon="open"
                  variant="filled"
                  @click="$go(insertPanelUrl)"
                >
                  {{ $t('tw.transcript.action.openEpisode') }}
                </k-button>
              </k-button-group>
            </k-section>
          </k-column>
        </k-grid>
      </k-view>
    </k-panel-inside>
  `,
};

const twTranscriptOverviewView = {
  props: {
    tab: {
      type: String,
      default: 'overview',
    },
    tabs: {
      type: Array,
      default: () => [],
    },
  },
  data() {
    return {
      loading: false,
      query: '',
      episodes: [],
      error: '',
    };
  },
  computed: {
    overviewColumns() {
      return {
        episode: {
          label: twTranscriptText(this, 'tw.transcript.table.episode', 'Episode'),
          type: 'text',
          width: '6rem',
        },
        name: {
          label: twTranscriptText(this, 'tw.transcript.table.name', 'Name'),
          type: 'html',
        },
        slug: {
          label: twTranscriptText(this, 'tw.transcript.table.slug', 'Slug'),
          type: 'text',
          width: '16rem',
        },
        status: {
          label: twTranscriptText(this, 'tw.transcript.table.status', 'Transcript'),
          type: 'html',
          width: '5rem',
          align: 'center',
        },
      };
    },
    overviewRows() {
      return this.episodes.map((episode) => {
        const episodeNumber = Number.isInteger(episode?.episodeNumber)
          ? `E${episode.episodeNumber}`
          : twTranscriptText(this, 'tw.transcript.table.noEpisode', 'No number');
        const title = twTranscriptEscapeHtml(episode?.title);
        const panelUrl = twTranscriptEscapeHtml(episode?.panelUrl);
        const slug = twTranscriptEscapeHtml(episode?.slug);
        const statusLabel = episode?.hasTranscriptBlock
          ? twTranscriptText(this, 'tw.transcript.status.available', 'Transcript available')
          : twTranscriptText(this, 'tw.transcript.status.missing', 'Transcript missing');

        return {
          episode: episodeNumber,
          name: `<a class="tw-transcript-overview-cell__title" href="${panelUrl}">${title}</a>`,
          slug,
          status: episode?.hasTranscriptBlock
            ? twTranscriptIconMarkup('check', statusLabel, 'available')
            : twTranscriptIconMarkup('cancel', statusLabel, 'missing'),
        };
      });
    },
  },
  mounted() {
    this.loadOverview();
  },
  methods: {
    async loadOverview() {
      this.loading = true;
      this.error = '';
      try {
        const result = await this.$api.get(`tw-transcript/overview?q=${encodeURIComponent(this.query.trim())}`);
        this.episodes = Array.isArray(result?.episodes) ? result.episodes : [];
      } catch (error) {
        this.error = error?.message || 'Overview konnte nicht geladen werden.';
        this.episodes = [];
      } finally {
        this.loading = false;
      }
    },
  },
  template: `
    <k-panel-inside class="tw-transcript-overview-view">
      <k-view>
        <k-header>{{ $t('tw.transcript.area.title') }}</k-header>
        <k-tabs :tab="tab" :tabs="tabs" />

        <k-section :headline="$t('tw.transcript.section.overview')">
          <k-field :label="$t('tw.transcript.field.episodeSearch')">
            <k-input
              type="search"
              icon="search"
              :value="query"
              :placeholder="$t('tw.transcript.placeholder.search')"
              @input="query = $event; loadOverview()"
            />
          </k-field>

          <k-box v-if="error" theme="negative" class="tw-transcript-message-box">
            {{ error }}
          </k-box>

          <k-box v-if="loading" theme="info" class="tw-transcript-message-box">
            {{ $t('tw.transcript.message.overviewLoading') }}
          </k-box>

          <k-table
            v-else
            :columns="overviewColumns"
            :rows="overviewRows"
            :empty="$t('tw.transcript.message.overviewEmpty')"
            :index="false"
          />
        </k-section>
      </k-view>
    </k-panel-inside>
  `,
};

const twTranscriptSettingsView = {
  props: {
    tab: {
      type: String,
      default: 'settings',
    },
    tabs: {
      type: Array,
      default: () => [],
    },
  },
  data() {
    return {
      loading: false,
      saving: false,
      source: 'manual',
      searchQuery: '',
      searchResults: [],
      searchingPages: false,
      searchTimer: null,
      searchRequest: 0,
      selectedRootIds: [],
      selectedRoots: [],
      error: '',
      success: '',
    };
  },
  mounted() {
    this.loadSettings();
  },
  methods: {
    async loadSettings() {
      this.loading = true;
      this.error = '';

      try {
        const result = await this.$api.get('tw-transcript/settings');
        this.source = result?.source === 'podcaster' ? 'podcaster' : 'manual';
        this.selectedRoots = Array.isArray(result?.roots) ? result.roots : [];
        this.selectedRootIds = this.selectedRoots.map((page) => String(page?.id ?? '').trim()).filter(Boolean);
      } catch (error) {
        this.error =
          error?.message || twTranscriptText(this, 'tw.transcript.error.settingsLoad', 'Settings could not be loaded.');
      } finally {
        this.loading = false;
      }
    },
    queueSearch() {
      if (this.source === 'podcaster') {
        return;
      }

      if (this.searchTimer) {
        clearTimeout(this.searchTimer);
      }

      this.searchTimer = setTimeout(() => {
        this.searchPages();
      }, 180);
    },
    async searchPages() {
      if (this.source === 'podcaster') {
        this.searchResults = [];
        this.searchingPages = false;
        return;
      }

      if (this.searchTimer) {
        clearTimeout(this.searchTimer);
        this.searchTimer = null;
      }

      const query = this.searchQuery.trim();
      const requestId = ++this.searchRequest;

      if (query === '') {
        this.searchResults = [];
        this.searchingPages = false;
        return;
      }

      this.searchingPages = true;

      try {
        const result = await this.$api.get(`tw-transcript/page-search?q=${encodeURIComponent(query)}`);

        if (requestId !== this.searchRequest) {
          return;
        }

        this.searchResults = Array.isArray(result?.pages)
          ? result.pages.filter((page) => this.selectedRootIds.includes(String(page?.id ?? '').trim()) === false)
          : [];
      } catch (error) {
        if (requestId !== this.searchRequest) {
          return;
        }

        this.error = error?.message || twTranscriptText(this, 'tw.transcript.error.pageSearch', 'Page search failed.');
      } finally {
        if (requestId === this.searchRequest) {
          this.searchingPages = false;
        }
      }
    },
    addRoot(page) {
      if (this.source === 'podcaster') {
        return;
      }

      const pageId = String(page?.id ?? '').trim();

      if (!pageId || this.selectedRootIds.includes(pageId)) {
        return;
      }

      this.selectedRootIds = [...this.selectedRootIds, pageId];
      this.selectedRoots = [...this.selectedRoots, page];
      this.searchQuery = '';
      this.searchResults = [];
      this.success = '';
    },
    removeRoot(pageId) {
      if (this.source === 'podcaster') {
        return;
      }

      const normalizedPageId = String(pageId ?? '').trim();
      this.selectedRootIds = this.selectedRootIds.filter((id) => id !== normalizedPageId);
      this.selectedRoots = this.selectedRoots.filter((page) => String(page?.id ?? '').trim() !== normalizedPageId);
      this.success = '';
    },
    async saveSettings() {
      if (this.source === 'podcaster') {
        return;
      }

      this.saving = true;
      this.error = '';
      this.success = '';

      try {
        const result = await this.$api.post('tw-transcript/settings', {
          rootIds: this.selectedRootIds,
        });

        this.selectedRoots = Array.isArray(result?.roots) ? result.roots : this.selectedRoots;
        this.selectedRootIds = this.selectedRoots.map((page) => String(page?.id ?? '').trim()).filter(Boolean);
        this.success = twTranscriptText(this, 'tw.transcript.success.settingsSaved', 'Settings saved.');
      } catch (error) {
        this.error =
          error?.message || twTranscriptText(this, 'tw.transcript.error.settingsSave', 'Settings could not be saved.');
      } finally {
        this.saving = false;
      }
    },
  },
  template: `
    <k-panel-inside class="tw-transcript-settings-view">
      <k-view>
        <k-header>{{ $t('tw.transcript.area.title') }}</k-header>
        <k-tabs :tab="tab" :tabs="tabs" />

        <k-grid variant="fields" class="k-sections tw-transcript-settings-layout">
          <k-column width="2/3">
            <k-section :headline="$t('tw.transcript.section.settings')">
              <k-text class="tw-transcript-message-box">
                {{ source === 'podcaster' ? $t('tw.transcript.info.settingsPodcaster') : $t('tw.transcript.info.settings') }}
              </k-text>

              <k-box v-if="success" theme="positive" class="tw-transcript-message-box">
                {{ success }}
              </k-box>

              <k-box v-if="error" theme="negative" class="tw-transcript-message-box">
                {{ error }}
              </k-box>

              <div v-if="source !== 'podcaster'" class="tw-transcript-episode-picker">
                <k-input
                  type="search"
                  icon="search"
                  :disabled="loading || saving"
                  :value="searchQuery"
                  :placeholder="$t('tw.transcript.placeholder.settingsSearch')"
                  @input="searchQuery = $event; queueSearch()"
                />
              </div>

              <k-text v-if="source !== 'podcaster' && searchQuery.trim() !== '' && searchingPages" class="tw-transcript-message-box">
                {{ $t('tw.transcript.message.searching') }}
              </k-text>

              <div
                v-if="source !== 'podcaster' && searchQuery.trim() !== '' && searchResults.length > 0"
                class="tw-transcript-picker-list"
              >
                <button
                  v-for="page in searchResults.slice(0, 5)"
                  :key="page.id"
                  type="button"
                  class="tw-transcript-picker-list__item"
                  @click="addRoot(page)"
                >
                  <span class="tw-transcript-picker-list__title">{{ page.title }}</span>
                  <span v-if="page.parentTitle || page.id" class="tw-transcript-picker-list__meta">
                    {{ [page.parentTitle, page.id].filter(Boolean).join(' · ') }}
                  </span>
                </button>
              </div>

              <k-empty v-else-if="source !== 'podcaster' && searchQuery.trim() !== '' && !searchingPages" icon="search">
                {{ $t('tw.transcript.message.pageSearchEmpty') }}
              </k-empty>

              <div v-if="selectedRoots.length > 0" class="tw-transcript-selected-list">
                <div
                  v-for="page in selectedRoots"
                  :key="page.id"
                  class="tw-transcript-selected-list__item"
                >
                  <div class="tw-transcript-selected-list__content">
                    <strong>{{ page.title }}</strong>
                    <span v-if="page.parentTitle || page.id">{{ [page.parentTitle, page.id].filter(Boolean).join(' · ') }}</span>
                  </div>
                  <k-button v-if="source !== 'podcaster'" icon="remove" size="sm" variant="filled" @click="removeRoot(page.id)">
                    {{ $t('tw.transcript.action.removeSelection') }}
                  </k-button>
                </div>
              </div>

              <k-box v-else theme="info" class="tw-transcript-message-box">
                {{ $t('tw.transcript.message.settingsEmpty') }}
              </k-box>

              <k-button-group v-if="source !== 'podcaster'" class="tw-transcript-actions">
                <k-button icon="check" variant="filled" :disabled="saving" @click="saveSettings">
                  {{ saving ? $t('tw.transcript.action.savingSettings') : $t('tw.transcript.action.saveSettings') }}
                </k-button>
              </k-button-group>
            </k-section>
          </k-column>
        </k-grid>
      </k-view>
    </k-panel-inside>
  `,
};

panel.plugin('tw/transcript', {
  blocks: {
    'tw-transcript': twTranscriptPreviewBlock,
  },
  components: {
    'k-tw-transcript-importer-view': twTranscriptImporterView,
    'k-tw-transcript-overview-view': twTranscriptOverviewView,
    'k-tw-transcript-settings-view': twTranscriptSettingsView,
  },
});
