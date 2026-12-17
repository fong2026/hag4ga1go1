(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key = 'hakkaStudio.v2';
  const defaults = {
    section: location.hash.slice(1) || 'lyrics',
    poem: '', topic: '', mandarin: '',
    hakka: '', pinyin: '',
    styleZh: '', sunoPrompt: '', sunoRomanization: '', styleTagIds: [], dialectId: 'hailu',
    creator: '', title: '', dualSubtitle: '',
  };
  let state;
  try { state = {...defaults, ...JSON.parse(localStorage.getItem(key) || '{}')}; }
  catch { state = {...defaults}; }
  if (state.section === 'song') state.section = 'suno';
  const requestedSection = location.hash.slice(1);
  if (requestedSection) state.section = requestedSection === 'song' ? 'suno' : requestedSection;
  if (!['lyrics','pronunciation','romanization','suno','collection'].includes(state.section)) state.section = 'lyrics';
  const save = () => localStorage.setItem(key, JSON.stringify(state));
  let speechUrl = null;
  const root = $('#app');
  const toast = (message) => {
    const el = $('#toast'); if (!el) return;
    el.textContent = message; el.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 2300);
  };
  const field = (label, id, value, placeholder, rows = 5) => `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea><div class="field-tools"><button class="btn secondary" type="button" data-copy="${id}">複製</button><button class="btn secondary" type="button" data-paste="${id}">貼上</button><button class="btn secondary" type="button" data-play="${id}">播放</button></div></div>`;

  root.classList.add('studio-v2');
  root.innerHTML = `
    <div class="hero"><div><div class="eyebrow">HAKKA SONGWRITING · HAILU</div><h1>客韻新唱</h1><p>從華語草稿、海陸客語字音到 Suno 提示詞，逐步整理你的創作。</p></div><span class="tag">海陸腔</span></div>
    <div class="nav-grid" role="tablist" aria-label="創作功能">
      <button type="button" data-tab="lyrics"><strong>A　歌詞生成</strong><small>華語草稿與手動編修</small></button>
      <button type="button" data-tab="pronunciation"><strong>B　客語字音轉譯</strong><small>漢字、拼音逐欄修訂</small></button>
      <button type="button" data-tab="romanization"><strong>C　域外對音</strong><small>客語拼音手動整理</small></button>
      <button type="button" data-tab="suno"><strong>D　Suno 提示詞</strong><small>曲風標籤與歌詞範本</small></button>
      <button type="button" data-tab="collection"><strong>E　創作集錦</strong><small>保存與瀏覽創作資料</small></button>
    </div>
    <section class="panel section-panel" id="section-lyrics" role="tabpanel">
      <div class="panel-head"><div><h2>A　歌詞生成</h2><p class="muted">目前不串接 AI；請自行撰寫或編修華語新詩與歌詞。</p></div><span class="tag">手動創作</span></div>
      <div class="grid2">
        <div class="panel"><h3>古詩詞轉華語新詩</h3>${field('古詩詞原文','poem',state.poem,'貼上希望改寫的古詩詞',4)}<div class="button-row"><button class="btn secondary" type="button" data-use="poem">帶入草稿供手動改寫</button></div></div>
        <div class="panel"><h3>主題提示寫華語歌詞</h3>${field('主題、意象或寫作方向','topic',state.topic,'例如：雨後返鄉、桐花、家人與山城',4)}<div class="button-row"><button class="btn secondary" type="button" data-use="topic">帶入草稿供手動編寫</button></div></div>
      </div>
      ${field('華語新詩／歌詞草稿','mandarin',state.mandarin,'在此自行撰寫、改寫及編修華語歌詞',8)}
      <div class="button-row"><button class="btn" id="copyToHakka" type="button">帶到客語字音區</button></div>
      <p class="small-note">「帶入」只會複製你輸入的文字，不會自動生成或改寫歌詞。</p>
    </section>
    <section class="panel section-panel" id="section-pronunciation" role="tabpanel">
      <div class="panel-head"><div><h2>B　客語字音轉譯</h2><p class="muted">可手動編輯華語草稿、海陸客語漢字及客語拼音。</p></div><span class="tag">人工校訂</span></div>
      <div class="status-note">華語轉海陸客語漢字仍由創作者手動轉寫與修訂。未收錄字不轉譯，拼音欄保留原漢字。</div>
      ${field('參考華語詩詞／歌詞','sourceMandarin',state.mandarin,'可從歌詞生成區帶入，也可自行貼上',5)}
      <div class="grid2">${field('海陸客語漢字（可編輯）','hakka',state.hakka,'手動輸入或編修經確認的海陸客語歌詞',7)}${field('海陸客語拼音（可編輯）','pinyin',state.pinyin,'由提供的字表標注後可手動修訂',7)}</div>
      <div class="button-row"><button class="btn" id="autoAnnotate" type="button">依標音檔標注拼音</button><button class="btn secondary" id="copyToRomanization" type="button">將拼音帶到域外對音</button></div>
      <div id="pronunciationStatus" aria-live="polite"></div>
      <div class="status-note">使用 Gohakka Pro 海陸腔語音服務；單次最多 300 字。按下朗讀才會將客語漢字送至服務，拼音不送出。</div>
      <div class="button-row"><button class="btn ghost" id="readHakka" type="button">🔊 朗讀客語漢字</button><audio id="hakkaAudio" controls hidden></audio></div>
      <div id="speechStatus" class="small-note" aria-live="polite"></div>
      ${field('雙字幕（每句最多 12 字一組）','dualSubtitle',state.dualSubtitle || '','依客語漢字與拼音產生；每組漢字下方顯示對應拼音',8)}
    </section>
    <section class="panel section-panel" id="section-romanization" role="tabpanel">
      <div class="panel-head"><div><h2>C　域外對音</h2><p class="muted">整理送入 Suno 的客語拼音對音稿。</p></div><span class="tag">海陸腔</span></div>
      <div class="status-note">依專案根目錄「域外拼音對照表.txt」逐音節查表轉換；未收錄的拼音會保留原文並列出供檢查。</div>
      ${field('海陸客語拼音','sunoSource','', '可從客語字音區帶入或手動貼上',6)}
      ${field('域外對音結果（可編輯）','sunoRomanization',state.sunoRomanization,'可手動修改轉換結果',6)}
      <div class="button-row"><button class="btn" id="convertExternal" type="button">依對照表轉換</button></div>
      <div id="externalStatus" aria-live="polite"></div>
    </section>
    <section class="panel section-panel" id="section-suno" role="tabpanel">
      <div class="panel-head"><div><h2>D　Suno 提示詞</h2><p class="muted">組合曲風提示詞與歌詞結構範本；不呼叫 Suno API。</p></div><span class="tag">本地提示詞</span></div>
      <div id="promptBuilder"><div class="empty">載入客語曲風標籤…</div></div>
    </section>
    <section class="panel section-panel" id="section-collection" role="tabpanel">
      <div class="panel-head"><div><h2>E　創作集錦</h2><p class="muted">保存創作者、歌曲名稱、客語歌詞、拼音與 Suno 提示詞。</p></div><span class="tag">輕量保存</span></div>
      <div class="grid2"><div class="field"><label for="creator">創作者名稱</label><input id="creator" maxlength="120" value="${esc(state.creator)}" placeholder="填寫創作者名稱"></div><div class="field"><label for="title">歌曲名稱</label><input id="title" maxlength="120" value="${esc(state.title)}" placeholder="填寫歌曲名稱"></div></div>
      <div class="button-row"><button class="btn" id="saveWork" type="button">保存到創作集錦</button><button class="btn secondary" id="refreshWorks" type="button">重新載入作品</button></div>
      <div id="worksMessage" class="small-note" role="status"></div>
      <p class="small-note">清單會沿用既有資料；原專案的示範作品可能一併顯示。</p>
      <div id="worksGrid" class="work-grid"><div class="empty">載入作品中…</div></div>
    </section>`;

  const fields = ['poem','topic','mandarin','hakka','pinyin','sunoRomanization','creator','title','dualSubtitle'];
  const bind = (id, keyName = id) => { const el = $('#'+id); if (el) { el.value = state[keyName] || ''; el.addEventListener('input', () => { state[keyName] = el.value; save(); }); } };
  fields.forEach(id => bind(id));
  const syncSource = () => { state.mandarin = $('#sourceMandarin').value; save(); };
  $('#sourceMandarin').value = state.mandarin;
  $('#sourceMandarin').addEventListener('input', syncSource);
  $('#sunoSource').value = state.pinyin;
  $('#sunoSource').addEventListener('input', e => { state.pinyin = e.target.value; save(); });
  let pronunciationUnits = [];
  function renderDualSubtitles(lines = null) {
    if (lines) pronunciationUnits = lines;
    const hanziLines = $('#hakka').value.split(/\r?\n/);
    const pinyinLines = $('#pinyin').value.split(/\r?\n/);
    const rendered = [];
    const sentenceEnd = /[。！？!?；;]/;
    hanziLines.forEach((raw, lineIndex) => {
      const hanzi = [...raw];
      const py = (pinyinLines[lineIndex] || '').trim().split(/\s+/).filter(Boolean);
      let groups = [];
      // Use the table's phrase groups when their syllables still match the editable pinyin.
      const units = pronunciationUnits[lineIndex] || [];
      if (units.length && units.filter(unit => !unit.separator).map(unit => unit.pinyin).join(' ').replace(/\s+/g,' ').trim() === py.join(' ')) {
        let groupH = '', groupP = '', count = 0;
        units.forEach(unit => {
          if (unit.separator) {
            if (groupH) { groups.push([groupH, groupP]); groupH = ''; groupP = ''; count = 0; }
            if (unit.hanzi.trim()) {
              if (sentenceEnd.test(unit.hanzi)) { groupH += unit.hanzi; groupP += unit.hanzi; groups.push([groupH, groupP]); groupH = ''; groupP = ''; count = 0; }
              else { groupH += unit.hanzi; groupP += unit.hanzi; count += [...unit.hanzi].length; }
            }
            return;
          }
          const size = [...unit.hanzi].length;
          if (groupH && count + size > 12) { groups.push([groupH, groupP]); groupH = ''; groupP = ''; count = 0; }
          groupH += unit.hanzi; groupP += `${groupP ? ' ' : ''}${unit.pinyin}`; count += size;
          if ([...unit.hanzi].some(ch => sentenceEnd.test(ch))) { groups.push([groupH,groupP]); groupH = ''; groupP = ''; count = 0; }
        });
        if (groupH) groups.push([groupH, groupP]);
      } else {
        let start = 0;
        for (let i = 0; i < hanzi.length; i++) if (sentenceEnd.test(hanzi[i])) { groups.push([hanzi.slice(start,i+1).join(''), py.slice(start,i+1).join(' ')]); start=i+1; }
        if (start < hanzi.length) groups.push([hanzi.slice(start).join(''), py.slice(start).join(' ')]);
        const chunked=[]; groups.forEach(([h,p]) => { const chars=[...h]; const tokens=p.split(/\s+/).filter(Boolean); for(let i=0;i<chars.length;i+=12) chunked.push([chars.slice(i,i+12).join(''), chars.length===tokens.length?tokens.slice(i,i+12).join(' '):(i===0?p:'')]); }); groups=chunked;
      }
      if (groups.length) rendered.push(groups.map(([h,p]) => `${h}\n${p}`).join('\n'));
    });
    state.dualSubtitle = rendered.join('\n\n');
    if ($('#dualSubtitle')) $('#dualSubtitle').value = state.dualSubtitle;
    save();
  }
  ['hakka','pinyin'].forEach(id => $('#'+id).addEventListener('input', () => renderDualSubtitles()));
  $$('[data-copy]').forEach(button => button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#'+button.dataset.copy).value); toast('已複製'); }
    catch { toast('無法存取剪貼簿，請檢查瀏覽器權限'); }
  }));
  $$('[data-paste]').forEach(button => button.addEventListener('click', async () => {
    try { const el=$('#'+button.dataset.paste); el.value=await navigator.clipboard.readText(); el.dispatchEvent(new Event('input',{bubbles:true})); toast('已貼上'); }
    catch { toast('無法讀取剪貼簿，請檢查瀏覽器權限'); }
  }));
  $$('[data-play]').forEach(button => button.addEventListener('click', async () => {
    const id=button.dataset.play;
    const hakkaIds=['hakka','pinyin','sunoSource','sunoRomanization'];
    const input_type=hakkaIds.includes(id)?'hanzi':'zh-TW';
    const text=(input_type==='hanzi'?$('#hakka').value:$('#'+id).value).trim();
    if(!text) return toast('請先輸入要朗讀的文字');
    if([...text].length>300) return toast('單次最多朗讀 300 字，請分段朗讀');
    const status=$('#speechStatus'), player=$('#hakkaAudio'); status.textContent='正在請求朗讀…';
    try { const response=await fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,accent:'hailu',input_type})});
      if((response.headers.get('content-type')||'').includes('application/json')) { const message=await response.json(); status.textContent=message.message||'朗讀服務暫不可用。'; return; }
      if(!response.ok) throw new Error(); if(speechUrl) URL.revokeObjectURL(speechUrl); speechUrl=URL.createObjectURL(await response.blob()); player.src=speechUrl; player.hidden=false; status.textContent='朗讀音訊已產生。'; await player.play();
    } catch { status.textContent='朗讀服務連線失敗，請稍後重試。'; }
  }));
  $('#readHakka').addEventListener('click', async () => {
    const text = $('#hakka').value.trim();
    const status = $('#speechStatus'); const player = $('#hakkaAudio');
    if (!text) return toast('請先輸入海陸客語漢字');
    if ([...text].length > 300) return toast('單次最多朗讀 300 字，請分段朗讀');
    status.textContent = '正在向 Gohakka 請求朗讀…';
    try {
      const response = await fetch('/api/tts', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({text, accent:'hailu', input_type:'hanzi'}),
      });
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const message = await response.json();
        status.textContent = message.message || '朗讀服務暫不可用。'; return;
      }
      if (!response.ok) throw new Error('request failed');
      if (speechUrl) URL.revokeObjectURL(speechUrl);
      speechUrl = URL.createObjectURL(await response.blob());
      player.src = speechUrl; player.hidden = false; status.textContent = '朗讀音訊已產生。';
      await player.play();
    } catch {
      status.textContent = '朗讀服務連線失敗，請稍後重試。';
    }
  });
  $('#autoAnnotate').addEventListener('click', async () => {
    const text = $('#hakka').value;
    if (!text.trim()) return toast('請先輸入海陸客語漢字');
    const status = $('#pronunciationStatus'); status.innerHTML = '<div class="status-note">正在依標音檔查找…</div>';
    try {
      const result = await api('/api/hailu/hanzi-to-pinyin', {
        method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({text}),
      });
      state.hakka = text; state.pinyin = result.lines.join('\n'); $('#pinyin').value = state.pinyin; save();
      renderDualSubtitles(result.units || []);
      const notes = [];
      if (result.oov.length) notes.push(`<div class="status-note pending">字表未收錄，請手動補音：${result.oov.map(esc).join('、')}</div>`);
      if (result.ambiguous.length) notes.push(`<div class="status-note pending">字表有多個讀音，依標音檔最前列採用：${result.ambiguous.map(esc).join('、')}</div>`);
      if (result.alignment_warnings.length) notes.push(`<div class="status-note pending">${result.alignment_warnings.map(x => `${esc(x.text)}：${esc(x.message)}`).join('<br>')}</div>`);
      const dictionary = result.dictionary || {};
      notes.unshift(`<div class="status-note">資料來源：${esc(dictionary.source || '未知')}；詞條 ${Number(dictionary.entries || 0).toLocaleString()} 筆。未收錄字保留原漢字；拼音欄可直接修改。</div>`);
      status.innerHTML = notes.join(''); toast('已依字表查找，請檢查提示並校訂');
    } catch {
      status.innerHTML = '<div class="status-note pending">字音查找失敗，請確認伺服器已啟動。</div>';
    }
  });
  const sectionIds = ['lyrics','pronunciation','romanization','suno','collection'];
  function showSection(name, changeHash = true) {
    if (name === 'song') name = 'suno';
    if (!sectionIds.includes(name)) name = 'lyrics';
    state.section = name; save();
    $$('.section-panel').forEach(el => el.classList.toggle('active', el.id === `section-${name}`));
    $$('[data-tab]').forEach(el => { const active = el.dataset.tab === name; el.classList.toggle('active', active); el.setAttribute('aria-selected', String(active)); });
    $$('[data-section-link]').forEach(el => el.classList.toggle('active', el.dataset.sectionLink === name));
    if (changeHash && location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`);
    if (name === 'collection') loadWorks();
  }
  $$('[data-tab]').forEach(el => el.addEventListener('click', () => showSection(el.dataset.tab)));
  $$('[data-section-link]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); showSection(el.dataset.sectionLink); }));
  window.addEventListener('hashchange', () => showSection(location.hash.slice(1), false));
  $$('[data-use]').forEach(el => el.addEventListener('click', () => {
    const source = el.dataset.use === 'poem' ? state.poem : state.topic;
    if (!source.trim()) return toast('請先輸入古詩詞或主題提示');
    state.mandarin = source; $('#mandarin').value = source; save(); toast('已帶入華語草稿，請自行編修');
  }));
  $('#copyToHakka').addEventListener('click', () => { state.mandarin = $('#mandarin').value; $('#sourceMandarin').value = state.mandarin; save(); showSection('pronunciation'); });
  $('#copyToRomanization').addEventListener('click', () => { state.pinyin = $('#pinyin').value; $('#sunoSource').value = state.pinyin; save(); showSection('romanization'); });
  $('#convertExternal').addEventListener('click', async () => {
    const source = $('#sunoSource').value;
    if (!source.trim()) return toast('請先輸入海陸客語拼音');
    const status = $('#externalStatus'); status.innerHTML = '<div class="status-note">正在依域外拼音對照表轉換…</div>';
    try {
      const result = await api('/api/hailu/pinyin-to-external', {
        method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({text:source}),
      });
      state.sunoRomanization = result.lines.join('\n'); $('#sunoRomanization').value = state.sunoRomanization; save();
      const notes = [`<div class="status-note">資料來源：${esc(result.table?.source || '未知')}；對照 ${Number(result.table?.entries || 0).toLocaleString()} 個音節。轉換結果可手動編輯。</div>`];
      if (result.oov.length) notes.push(`<div class="status-note pending">下列拼音未收錄，已保留原文：${result.oov.map(esc).join('、')}</div>`);
      status.innerHTML = notes.join(''); toast('域外對音轉換完成');
    } catch {
      status.innerHTML = '<div class="status-note pending">域外對音轉換失敗，請確認對照表已載入。</div>';
    }
  });
  async function api(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error((await response.text()).slice(0, 240));
    return response.json();
  }
  async function mountPromptBuilder() {
    try {
      const config = await api('/static/tags_config.json');
      let saved = {tagIds:state.styleTagIds, dialectId:state.dialectId};
      try { saved = {...saved, ...JSON.parse(localStorage.getItem('hakkaSunoBuilder.v1') || '{}')}; } catch {}
      const builder = new window.HakkaSunoPromptBuilder(config, saved);
      builder.mount($('#promptBuilder'), result => {
        state.styleTagIds = result.tagIds;
        state.dialectId = result.dialectId;
        state.styleZh = result.tags.map(tag => tag.zh).join('、');
        state.sunoPrompt = result.prompt;
        save();
      });
    } catch {
      $('#promptBuilder').innerHTML = '<div class="status-note pending">標籤設定載入失敗，請重新整理頁面。</div>';
    }
  }
  mountPromptBuilder();
  function workCard(w) {
    return `<article class="work-card"><div class="eyebrow">${esc(w.creator_name || '創作者未填')}</div><h3>${esc(w.title || '未命名作品')}</h3><div class="tag">海陸腔</div><div class="panel"><h4>客語歌詞</h4><pre class="detail-pre">${esc(w.hanzi || '')}</pre><h4>客語拼音</h4><pre class="detail-pre">${esc(w.pinyin || '')}</pre><h4>Suno 域外拼音</h4><pre class="detail-pre">${esc(w.suno_romanization || '')}</pre><h4>Suno 提示詞</h4><pre class="detail-pre">${esc(w.style_prompt || '')}</pre></div></article>`;
  }
  async function loadWorks() {
    const box = $('#worksGrid'); if (!box) return;
    box.innerHTML = '<div class="empty">載入作品中…</div>';
    try {
      const items = await api('/api/works');
      box.innerHTML = items.map(workCard).join('') || '<div class="empty">尚無保存的作品</div>';
    } catch { box.innerHTML = '<div class="empty">作品載入失敗，請確認服務已啟動。</div>'; }
  }
  $('#refreshWorks').addEventListener('click', loadWorks);
  $('#saveWork').addEventListener('click', async () => {
    state.creator = $('#creator').value.trim(); state.title = $('#title').value.trim();
    if (!state.creator) return toast('請先填寫創作者名稱');
    if (!state.title) return toast('請先填寫歌曲名稱');
    const payload = {
      creator_name: state.creator, title: state.title, icon: '🎵',
      hanzi: $('#hakka').value, pinyin: $('#pinyin').value,
      suno_romanization: $('#sunoRomanization').value,
      style_prompt: $('#sunoPrompt')?.value || state.sunoPrompt,
      lyric_prompt: $('#sunoRomanization').value || $('#hakka').value,
      style_zh: state.styleZh,
    };
    const form = new FormData(); form.append('payload', JSON.stringify(payload));
    const msg = $('#worksMessage'); msg.textContent = '正在保存…';
    try { await api('/api/works', {method:'POST', body:form}); msg.textContent = '作品已保存。'; toast('已保存到創作集錦'); await loadWorks(); }
    catch { msg.textContent = '保存失敗，請確認服務已啟動後重試。'; }
  });
  showSection(state.section, false);
})();
