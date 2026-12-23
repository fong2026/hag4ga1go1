(() => {
  const FEEDBACK_KEY = 'hakkaSunoFeedback.v1';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  class HakkaSunoPromptBuilder {
    constructor(config, saved = {}) {
      this.config = config;
      this.selectedTagIds = new Set(saved.tagIds || []);
      this.selectedDialectId = 'hailu';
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

    promptFor(ids = this.selectedTagIds, dialectId = 'hailu') {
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
      const chorus = catchy ? '[Chorus - Catchy Anthemic Hook, about 30–35 sec]' : '[Chorus - about 30–35 sec]';
      const instrumentIds = new Set(['trad_instruments', 'mod_instruments']);
      const instruments = this.selectedTags().filter(tag => instrumentIds.has(tag.categoryId) && !tag.isStructureBoost);
      const instrumentLabel = instruments.map(tag => tag.soloLabel || tag.en).filter(Boolean).join(' + ');
      const breakTag = instrumentLabel ? `[Instrumental Break - ${instrumentLabel}, about 10–15 sec]` : '[Instrumental Break - about 10–15 sec]';
      return [
        '[Target Duration: about 3:00–3:30]',
        '[Intro - short instrumental, about 5–10 seconds]',
        '',
        '[Verse 1 - about 30–35 sec]',
        '',
        '',
        '[Pre-Chorus - about 15–20 sec]',
        '',
        '',
        chorus,
        '',
        '',
        '[Verse 2 - about 30–35 sec]',
        '',
        '',
        breakTag,
        '',
        '',
        chorus,
        '',
        '',
        '[Outro - about 15–20 sec]',
        '[Fade Out]',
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
      const presetButtons = this.config.presets.map(p => `<button class="btn secondary small preset-btn" type="button" data-preset="${esc(p.id)}" title="${esc(p.description)}">${esc(p.name)}</button>`).join('');
      const categories = [...this.config.categories].sort((a,b) => a.order - b.order).map(category => `
        <fieldset class="tag-category" data-category="${esc(category.id)}">
          <legend>${esc(category.title)}${category.maxSelect ? `（最多 ${category.maxSelect} 項）` : ''}${category.singleSelect ? '（單選）' : ''}</legend>
          <div class="chiprow">${category.tags.map(tag => `<button type="button" class="chip prompt-tag" data-tag-id="${esc(tag.id)}" aria-pressed="false">${esc(tag.zh)}</button>`).join('')}</div>
        </fieldset>`).join('');
      this.container.innerHTML = `
        <div class="prompt-toolbar">
          <span class="tag">客語腔調：海陸腔</span>
          <button class="btn secondary" id="randomMix" type="button">🎲 AI隨機混搭</button>
        </div>
        <div class="prompt-presets"><strong>經典客家靈感範本</strong><div class="button-row">${presetButtons}</div></div>
        ${categories}
        <div id="promptWarnings" aria-live="polite"></div>
        <div class="field"><label for="sunoPrompt">Suno Style Prompt</label><textarea id="sunoPrompt" rows="3" maxlength="200" spellcheck="false"></textarea><div class="prompt-meter" id="promptMeter" aria-live="polite"></div><div class="field-tools"><button class="btn utility-button" type="button" data-clear="sunoPrompt">清空</button><button class="btn utility-button" id="copySunoPrompt" type="button" data-copy="sunoPrompt">複製</button><button class="btn utility-button" type="button" data-paste="sunoPrompt">貼上</button></div></div>
        <div class="button-row prompt-actions">
          <button class="btn ghost" type="button" data-rating="natural">👍 咬字自然</button>
          <button class="btn ghost" type="button" data-rating="stumbles">👎 容易倒字</button>
        </div>
        <section class="lyrics-template-layout" aria-label="歌詞結構範本與填寫指南">
          <div class="field lyrics-template-editor"><label for="lyricsTemplate">歌詞結構範本</label><textarea id="lyricsTemplate" rows="14" spellcheck="false"></textarea><div class="field-tools"><button class="btn utility-button" type="button" data-clear="lyricsTemplate">清空</button><button class="btn utility-button" id="copyLyricsTemplate" type="button" data-copy="lyricsTemplate">複製</button><button class="btn utility-button" type="button" data-paste="lyricsTemplate">貼上</button></div></div>
          <aside class="lyrics-structure-guide"><h3>結構標籤與填寫指南</h3><p class="guide-intro"><strong>時間提示：</strong>以全曲約 3:00～3:30 為參考：前奏 5～10 秒、主歌各 30～35 秒、導歌 15～20 秒、副歌各 30～35 秒、間奏 10～15 秒、尾奏 15～20 秒。這些是估算範圍，實際長度會因速度、歌詞量及 Suno 生成結果而異；可在 Suno 的 Duration 設定調整全曲長度。</p><p class="guide-intro"><strong>建議材料：</strong>歌詞主題、場景、人物、心境、情節轉折、核心情感，以及間奏樂器提示。</p>
            <div class="guide-item"><strong>[Intro]｜前奏</strong><p>建議 5～10 秒，以純樂器建立氣氛；需要人聲時再調整範本標籤。</p></div>
            <div class="guide-item"><strong>[Verse 1]｜主歌 1</strong><p>說故事、鋪陳背景與情境；填入場景、時間、人物心境或故事開端。通常 4～8 句。</p></div>
            <div class="guide-item"><strong>[Pre-Chorus]｜導歌／預副歌</strong><p>承接主歌並推高情緒；填入語氣轉折、漸強情緒或即將爆發的心理準備。通常 2～4 句。</p></div>
            <div class="guide-item"><strong>[Chorus]｜副歌</strong><p>全曲高潮與記憶點；放入核心主題、直接情感與容易重複的 Hook。通常 4～8 句。</p></div>
            <div class="guide-item"><strong>[Verse 2]｜主歌 2</strong><p>推進情節、加深衝突或換角度描寫；句數與字數盡量接近主歌 1。</p></div>
            <div class="guide-item"><strong>[Instrumental Break]｜間奏</strong><p>此段不填歌詞；可留白，或註明樂器，例如 [Instrumental Break - Soft Piano]。</p></div>
            <div class="guide-item"><strong>[Outro]｜尾奏</strong><p>讓情緒沉澱並收尾；可輕聲重複副歌句、使用感嘆詞，或加上 [Fade Out]／[End]。</p></div>
          </aside>
        </section>`;

      this.container.querySelectorAll('[data-tag-id]').forEach(button => button.addEventListener('click', () => this.toggle(button.dataset.tagId)));
      this.container.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => this.applyPreset(button.dataset.preset)));
      this.container.querySelector('#randomMix').addEventListener('click', () => this.randomMix());
      this.container.querySelector('#sunoPrompt').addEventListener('input', event => {
        this.updateMeter(event.target.value);
        this.onChange({prompt:event.target.value, lyricsTemplate:this.lyricsTemplate(), tagIds:[...this.selectedTagIds], dialectId:this.selectedDialectId, tags:this.selectedTags()});
      });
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
      const dialect = 'hailu';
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
