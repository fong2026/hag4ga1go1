(() => {
  const FEEDBACK_KEY = 'hakkaSunoFeedback.v1';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  class HakkaSunoPromptBuilder {
    constructor(config, saved = {}) {
      this.config = config;
      this.selectedTagIds = new Set(saved.tagIds || []);
      this.selectedDialectId = config.dialects.some(d => d.id === saved.dialectId)
        ? saved.dialectId
        : (config.dialects.some(d => d.id === 'hailu') ? 'hailu' : config.dialects[0]?.id);
      this.tagMap = new Map();
      for (const category of config.categories) {
        for (const tag of category.tags) this.tagMap.set(tag.id, {...tag, categoryId: category.id, category});
      }
      this.onChange = () => {};
      this.container = null;
      this.message = '';
    }

    tag(id) { return this.tagMap.get(id); }
    selectedTags(ids = this.selectedTagIds) { return [...ids].map(id => this.tag(id)).filter(Boolean); }
    categoryCount(categoryId, ids = this.selectedTagIds) { return this.selectedTags(ids).filter(t => t.categoryId === categoryId).length; }
    dialect() { return this.config.dialects.find(d => d.id === this.selectedDialectId); }

    hardConflict(targetId, ids = this.selectedTagIds) {
      const target = this.tag(targetId);
      if (!target) return null;
      for (const selectedId of ids) {
        if (selectedId === targetId) continue;
        const selected = this.tag(selectedId);
        if (!selected) continue;
        const pair = new Set([selectedId, targetId]);
        const isSoft = (this.config.settings.softConflicts || []).some(rule => rule.tags.every(id => pair.has(id)));
        if (isSoft) continue;
        if ((target.incompatibleWith || []).includes(selectedId) || (selected.incompatibleWith || []).includes(targetId)) {
          return selected;
        }
      }
      return null;
    }

    promptFor(ids = this.selectedTagIds, dialectId = this.selectedDialectId) {
      const dialect = this.config.dialects.find(d => d.id === dialectId);
      const mappings = this.selectedTags(ids).filter(tag => !tag.isStructureBoost && tag.en).map(tag => tag.en);
      return [this.config.settings.basePrefix, dialect?.en, ...mappings, this.config.settings.baseSuffix]
        .filter(Boolean).join(', ');
    }

    conflicts() {
      const ids = [...this.selectedTagIds];
      const notes = [];
      if (this.selectedTagIds.has('old_mountain_song')) {
        notes.push('老山歌採自由拍；快板、EDM 與 808 已停用，以免節奏衝突影響咬字。');
      }
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const pair = new Set([ids[i], ids[j]]);
          const rule = (this.config.settings.softConflicts || []).find(item => item.tags.every(id => pair.has(id)));
          if (rule) notes.push(rule.message);
        }
      }
      return [...new Set(notes)];
    }

    lyricsTemplate() {
      const catchy = this.selectedTags().some(tag => tag.isStructureBoost);
      const chorus = catchy ? '[Chorus - Catchy Anthemic Hook]' : '[Chorus]';
      const instrumentIds = new Set(['trad_instruments', 'mod_instruments']);
      const instruments = this.selectedTags().filter(tag => instrumentIds.has(tag.categoryId) && !tag.isStructureBoost);
      const instrumentLabel = instruments.map(tag => tag.soloLabel || tag.en).filter(Boolean).join(' + ');
      const breakTag = instrumentLabel ? `[Instrumental Break - ${instrumentLabel}]` : '[Instrumental Break]';
      return [
        '[Verse 1]',
        '',
        '[Pre-Chorus]',
        '',
        chorus,
        '',
        '[Verse 2]',
        '',
        breakTag,
        '',
        chorus,
        '',
        '[Outro]',
        ''
      ].join('\n');
    }

    mount(container, onChange = () => {}) {
      this.container = container;
      this.onChange = onChange;
      this.render();
      this.update();
      return this;
    }

    render() {
      const dialectOptions = this.config.dialects.map(d => `<option value="${esc(d.id)}">${esc(d.zh)}</option>`).join('');
      const presetButtons = this.config.presets.map(p => `<button class="btn secondary small preset-btn" type="button" data-preset="${esc(p.id)}" title="${esc(p.description)}">${esc(p.name)}</button>`).join('');
      const categories = [...this.config.categories].sort((a,b) => a.order - b.order).map(category => `
        <fieldset class="tag-category" data-category="${esc(category.id)}">
          <legend>${esc(category.title)}${category.maxSelect ? `（最多 ${category.maxSelect} 項）` : ''}${category.singleSelect ? '（單選）' : ''}</legend>
          <div class="chiprow">${category.tags.map(tag => `<button type="button" class="chip prompt-tag" data-tag-id="${esc(tag.id)}" aria-pressed="false">${esc(tag.zh)}</button>`).join('')}</div>
        </fieldset>`).join('');
      this.container.innerHTML = `
        <div class="prompt-toolbar">
          <label class="field dialect-field"><span>客語腔調</span><select id="promptDialect">${dialectOptions}</select></label>
          <button class="btn secondary" id="randomMix" type="button">🎲 手氣不錯・隨機混搭</button>
        </div>
        <div class="prompt-presets"><strong>經典客家靈感範本</strong><div class="button-row">${presetButtons}</div></div>
        ${categories}
        <div id="promptWarnings" aria-live="polite"></div>
        <div class="field"><label for="sunoPrompt">Suno Style Prompt</label><textarea id="sunoPrompt" rows="3" maxlength="200" spellcheck="false"></textarea><div class="prompt-meter" id="promptMeter" aria-live="polite"></div></div>
        <div class="button-row prompt-actions">
          <button class="btn" id="copySunoPrompt" type="button">複製 Style Prompt</button>
          <button class="btn ghost" type="button" data-rating="natural">👍 咬字自然</button>
          <button class="btn ghost" type="button" data-rating="stumbles">👎 容易倒字</button>
        </div>
        <div class="field"><label for="lyricsTemplate">歌詞結構範本</label><textarea id="lyricsTemplate" rows="14" spellcheck="false"></textarea><div class="button-row"><button class="btn secondary" id="copyLyricsTemplate" type="button">複製歌詞範本</button></div></div>`;

      this.container.querySelector('#promptDialect').value = this.selectedDialectId;
      this.container.querySelector('#promptDialect').addEventListener('change', event => {
        if (this.promptFor(this.selectedTagIds, event.target.value).length > this.config.settings.maxChars) {
          this.message = `這個腔調會使提示詞超過 ${this.config.settings.maxChars} 字元，已還原。`;
          event.target.value = this.selectedDialectId;
          this.update();
          return;
        }
        this.selectedDialectId = event.target.value;
        this.message = '';
        this.update();
      });
      this.container.querySelectorAll('[data-tag-id]').forEach(button => button.addEventListener('click', () => this.toggle(button.dataset.tagId)));
      this.container.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => this.applyPreset(button.dataset.preset)));
      this.container.querySelector('#randomMix').addEventListener('click', () => this.randomMix());
      this.container.querySelector('#sunoPrompt').addEventListener('input', event => {
        this.updateMeter(event.target.value);
        this.onChange({prompt:event.target.value, lyricsTemplate:this.lyricsTemplate(), tagIds:[...this.selectedTagIds], dialectId:this.selectedDialectId, tags:this.selectedTags()});
      });
      this.container.querySelector('#copySunoPrompt').addEventListener('click', () => this.copy(this.container.querySelector('#sunoPrompt').value));
      this.container.querySelector('#copyLyricsTemplate').addEventListener('click', () => this.copy(this.container.querySelector('#lyricsTemplate').value));
      this.container.querySelectorAll('[data-rating]').forEach(button => button.addEventListener('click', () => this.saveFeedback(button.dataset.rating)));
    }

    toggle(id) {
      if (this.selectedTagIds.has(id)) {
        this.selectedTagIds.delete(id);
        this.message = '';
        this.update();
        return;
      }
      const tag = this.tag(id);
      if (!tag) return;
      const candidate = new Set(this.selectedTagIds);
      const conflicting = this.hardConflict(id, candidate);
      if (conflicting) {
        this.message = `「${tag.zh}」與「${conflicting.zh}」不建議同時選取。`;
        this.update();
        return;
      }
      const count = this.categoryCount(tag.categoryId, candidate);
      if (tag.category.singleSelect && count) {
        const previous = this.selectedTags(candidate).find(item => item.categoryId === tag.categoryId);
        candidate.delete(previous.id);
      } else if (tag.category.maxSelect && count >= tag.category.maxSelect) {
        this.message = `${tag.category.title}最多選 ${tag.category.maxSelect} 項。`;
        this.update();
        return;
      }
      candidate.add(id);
      const prompt = this.promptFor(candidate);
      if (prompt.length > this.config.settings.maxChars) {
        this.message = `加入「${tag.zh}」會超過 ${this.config.settings.maxChars} 字元，已取消。`;
        this.update();
        return;
      }
      this.selectedTagIds = candidate;
      this.message = '';
      this.update();
    }

    applyPreset(presetId) {
      const preset = this.config.presets.find(item => item.id === presetId);
      if (!preset) return;
      const ids = new Set();
      for (const id of preset.tagIds) {
        const tag = this.tag(id);
        if (!tag || this.hardConflict(id, ids) || (tag.category.maxSelect && [...ids].map(x => this.tag(x)).filter(x => x?.categoryId === tag.categoryId).length >= tag.category.maxSelect)) {
          this.message = `「${preset.name}」含有超出限制或互斥的標籤，未套用。`;
          this.update();
          return;
        }
        ids.add(id);
      }
      const dialect = this.config.dialects.some(d => d.id === preset.dialect) ? preset.dialect : this.selectedDialectId;
      if (this.promptFor(ids, dialect).length > this.config.settings.maxChars) {
        this.message = `「${preset.name}」超過 ${this.config.settings.maxChars} 字元，未套用。`;
        this.update();
        return;
      }
      this.selectedTagIds = ids;
      this.selectedDialectId = dialect;
      this.message = `已套用「${preset.name}」。`;
      this.update();
    }

    randomMix() {
      this.selectedTagIds = new Set();
      this.message = '';
      for (const category of [...this.config.categories].sort((a,b) => a.order - b.order)) {
        const options = [...category.tags].sort(() => Math.random() - 0.5);
        for (const tag of options) {
          const candidate = new Set(this.selectedTagIds);
          candidate.add(tag.id);
          if (!this.hardConflict(tag.id, this.selectedTagIds) && this.promptFor(candidate).length <= this.config.settings.maxChars) {
            this.selectedTagIds.add(tag.id);
            break;
          }
        }
      }
      this.message = '已從各分類隨機挑選相容標籤。';
      this.update();
    }

    update() {
      const prompt = this.promptFor();
      const promptInput = this.container.querySelector('#sunoPrompt');
      promptInput.value = prompt;
      this.container.querySelector('#promptDialect').value = this.selectedDialectId;
      this.container.querySelector('#lyricsTemplate').value = this.lyricsTemplate();
      this.updateMeter(prompt);

      this.container.querySelectorAll('[data-tag-id]').forEach(button => {
        const id = button.dataset.tagId;
        const selected = this.selectedTagIds.has(id);
        const conflict = !selected && this.hardConflict(id);
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
        button.disabled = Boolean(conflict);
        button.title = conflict ? `與「${conflict.zh}」互斥` : '';
      });

      const softWarnings = this.conflicts().map(message => `<div class="status-note pending">${esc(message)}</div>`);
      const info = this.message ? `<div class="status-note ${this.message.includes('超過') || this.message.includes('互斥') || this.message.includes('最多') ? 'pending' : ''}">${esc(this.message)}</div>` : '';
      this.container.querySelector('#promptWarnings').innerHTML = [...softWarnings, info].filter(Boolean).join('');
      localStorage.setItem('hakkaSunoBuilder.v1', JSON.stringify({tagIds:[...this.selectedTagIds], dialectId:this.selectedDialectId}));
      this.onChange({prompt, lyricsTemplate:this.lyricsTemplate(), tagIds:[...this.selectedTagIds], dialectId:this.selectedDialectId, tags:this.selectedTags()});
    }

    updateMeter(value) {
      const count = value.length;
      const meter = this.container.querySelector('#promptMeter');
      meter.textContent = `目前字元數：${count} / ${this.config.settings.maxChars}`;
      meter.classList.toggle('warning', count > this.config.settings.warningChars && count <= this.config.settings.maxChars);
      meter.classList.toggle('over-limit', count > this.config.settings.maxChars);
      this.container.querySelector('#copySunoPrompt').disabled = count > this.config.settings.maxChars;
    }

    async copy(value) {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const temp = document.createElement('textarea'); temp.value = value; document.body.appendChild(temp); temp.select(); document.execCommand('copy'); temp.remove();
      }
      this.message = '已複製到剪貼簿。';
      const warnings = this.conflicts().map(message => `<div class="status-note pending">${esc(message)}</div>`);
      warnings.push(`<div class="status-note">${esc(this.message)}</div>`);
      this.container.querySelector('#promptWarnings').innerHTML = warnings.join('');
    }

    saveFeedback(rating) {
      let records = [];
      try { records = JSON.parse(localStorage.getItem(FEEDBACK_KEY) || '[]'); if (!Array.isArray(records)) records = []; } catch { records = []; }
      records.push({rating, tagIds:[...this.selectedTagIds], dialectId:this.selectedDialectId, createdAt:new Date().toISOString()});
      localStorage.setItem(FEEDBACK_KEY, JSON.stringify(records.slice(-100)));
      const feedback = rating === 'natural' ? '已記錄「咬字自然」回饋。' : '已記錄「容易倒字」回饋。';
      const warnings = this.conflicts().map(message => `<div class="status-note pending">${esc(message)}</div>`);
      warnings.push(`<div class="status-note">${feedback}資料只保存在這台裝置。</div>`);
      this.container.querySelector('#promptWarnings').innerHTML = warnings.join('');
    }
  }

  window.HakkaSunoPromptBuilder = HakkaSunoPromptBuilder;
})();
