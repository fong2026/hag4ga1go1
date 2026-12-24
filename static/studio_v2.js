(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key = 'hakkaStudio.v2';
  const defaults = {
    section: location.hash.slice(1) || 'workflow',
    poem: '', topic: '', mandarin: '',
    hakka: '', pinyin: '',
    styleZh: '', sunoPrompt: '', sunoRomanization: '', styleTagIds: [], dialectId: 'hailu',
    creator: '', title: '', dualSubtitle: '', sunoLyrics: '',
    dualLineLength: 12,
    workflowDialect: '海陸', workflowAddSunoTags: false, workflowTargetScheme: 'table',
  };
  let state;
  try { state = {...defaults, ...JSON.parse(localStorage.getItem(key) || '{}')}; }
  catch { state = {...defaults}; }
  state.dualLineLength = Math.max(6, Math.min(18, Number.parseInt(state.dualLineLength, 10) || 12));
  if (state.section === 'song') state.section = 'suno';
  const requestedSection = location.hash.slice(1);
  if (requestedSection) state.section = requestedSection === 'song' ? 'suno' : requestedSection;
  if (!['workflow','lyrics','pronunciation','romanization','suno','collection'].includes(state.section)) state.section = 'workflow';
  const save = () => localStorage.setItem(key, JSON.stringify(state));
  let speechUrl = null;
  const root = $('#app');
  const toast = (message) => {
    const el = $('#toast'); if (!el) return;
    el.textContent = message; el.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 2300);
  };
  const pronunciationPlaybackFields = new Set(['hakka', 'pinyin', 'dualSubtitle']);
  const field = (label, id, value, placeholder, rows = 5, withPlay = false, showLabel = true) => `<div class="field">${showLabel?`<label for="${id}">${label}</label>`:''}<textarea id="${id}" aria-label="${esc(label)}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea><div class="field-tools"><button class="btn utility-button" type="button" data-clear="${id}">清空</button><button class="btn utility-button" type="button" data-copy="${id}">複製</button><button class="btn utility-button" type="button" data-paste="${id}">貼上</button>${withPlay && pronunciationPlaybackFields.has(id)?`<button class="btn utility-button" type="button" data-play="${id}">播放</button>`:''}</div></div>`;

  root.classList.add('studio-v2');
  root.innerHTML = `
    <div class="hero"><div class="hero-main"><img class="hero-logo" src="/static/hakka-melody-logo.png" alt="客韻新唱標誌"><div><div class="eyebrow">HAKKA SONGWRITING · HAILU</div><h1>客韻新唱</h1><p>從華語草稿、海陸客語字音到 Suno 提示詞，逐步整理你的創作。</p></div></div><span class="tag">海陸腔</span></div>
    <section class="panel section-panel" id="section-workflow" role="tabpanel">
      <div class="panel-head"><div><h2>古詩詞新譯</h2><p class="muted">將文言詩詞轉為可編輯的新譯詩詞。</p></div><span class="tag">逐步編修</span></div>
      <div class="workflow-grid">
        <article class="workflow-card" id="workflow-stage-1"><h3>文言詩詞</h3><textarea id="wfPoem" aria-label="文言詩詞原文" rows="7" placeholder="月落烏啼霜滿天，江楓漁火對愁眠。">${esc(state.poem)}</textarea><div class="field-tools"><button class="btn utility-button" id="wfClearPoem" data-clear="wfPoem" type="button">清空</button><button class="btn utility-button" type="button" data-copy="wfPoem">複製</button><button class="btn utility-button" type="button" data-paste="wfPoem">貼上</button></div><div class="workflow-tools"><span id="wfPoemCount" class="small-note">字數：0</span><button class="btn secondary small" id="wfSamplePoem" type="button">載入範例詩詞</button></div><div id="wfStage1Message" class="workflow-message" aria-live="polite"></div><div class="column-actions"><button class="btn workflow-submit column-action-button" id="wfStep1" type="button">轉譯成新詩</button></div></article>
        <article class="workflow-card" id="workflow-stage-2"><h3>新譯詩詞</h3><div id="wfStep2Stale" class="workflow-stale" hidden>文言詩詞內容已更新，如需同步請重新點擊轉譯按鈕。</div><textarea id="wfModernPoem" aria-label="新譯詩詞" rows="7" placeholder="轉譯結果會顯示在這裡，也可以直接貼上或手動編修。">${esc(state.mandarin)}</textarea><div class="field-tools"><button class="btn utility-button" type="button" data-clear="wfModernPoem">清空</button><button class="btn utility-button" type="button" data-copy="wfModernPoem">複製</button><button class="btn utility-button" type="button" data-paste="wfModernPoem">貼上</button></div><div id="wfStage2Message" class="workflow-message" aria-live="polite"></div><div class="column-actions"><button class="btn secondary transfer-button column-action-button" id="copyToLyrics" type="button">帶到客語歌詞生成頁</button></div></article>
      </div>
    </section>
    <section class="panel section-panel" id="section-lyrics" role="tabpanel">
      <div class="panel-head"><div><h2>客語歌詞生成</h2><p class="muted">輸入新譯詩詞，使用 GoHakka 轉成海陸客語後仍可手動編輯。</p></div><span class="tag">海陸腔</span></div>
      <div class="grid2 paired-columns">
        <div class="panel"><h3>新譯詩詞</h3>${field('新譯詩詞','mandarin',state.mandarin,'貼上或編修新譯詩詞',8,false,false)}<div class="column-actions"><button class="btn column-action-button" id="translateHakka" type="button">轉成海陸客語</button></div></div>
        <div class="panel"><h3>客語歌詞</h3>${field('海陸客語歌詞','hakkaLyrics',state.hakka,'轉譯結果會顯示於此，也可手動修改',8,false,false)}<div class="column-actions"><button class="btn secondary transfer-button column-action-button" id="copyToHakkaPronunciation" type="button">帶到客語漢字標音</button></div></div>
      </div>
      <div id="hakkaTranslationStatus" class="small-note" role="status"></div>
    </section>
    <section class="panel section-panel" id="section-pronunciation" role="tabpanel">
      <div class="panel-head"><div><h2>客語漢字標音</h2><p class="muted">可手動編輯海陸客語漢字及客語拼音。</p></div><span class="tag">人工校訂</span></div>
      <div class="status-note">未收錄字不轉譯，拼音欄保留原漢字。</div>
      <div class="grid2 paired-columns"><div class="action-column">${field('海陸客語漢字（可編輯）','hakka',state.hakka,'手動輸入或編修經確認的海陸客語歌詞',7,true)}<div class="column-actions"><button class="btn column-action-button" id="autoAnnotate" type="button">標注客語拼音</button></div></div><div class="action-column">${field('海陸客語拼音（可編輯）','pinyin',state.pinyin,'由提供的字表標注後可手動修訂',7,true)}<div class="column-actions"><button class="btn secondary transfer-button column-action-button" id="copyToRomanization" type="button">將拼音帶到域外對音</button></div></div></div>
      <div id="pronunciationStatus" aria-live="polite"></div>
      <div class="status-note">使用 Gohakka Pro 海陸腔語音服務；單次最多 300 字。按下朗讀才會將客語漢字送至服務，拼音不送出。</div>
      <div class="button-row subtitle-controls"><label for="dualLineLength">雙字幕每行字數<select id="dualLineLength" aria-label="雙字幕每行字數">${Array.from({length:13},(_,index)=>index+6).map(size=>`<option value="${size}" ${size===state.dualLineLength?'selected':''}>${size} 字</option>`).join('')}</select></label><button class="btn utility-button" id="formatSubtitleLines" type="button">每行字數編排</button><audio id="hakkaAudio" controls hidden></audio></div>
      <div id="speechStatus" class="small-note" aria-live="polite"></div>
      ${field('雙字幕（每行 6–18 字）','dualSubtitle',state.dualSubtitle || '','依客語漢字與拼音產生；可選每行字數後重新編排',8,true)}
    </section>
    <section class="panel section-panel" id="section-romanization" role="tabpanel">
      <div class="panel-head"><div><h2>C　域外對音</h2><p class="muted">整理送入 Suno 的客語拼音對音稿。</p></div><span class="tag">海陸腔</span></div>
      <div class="status-note">將客語拼音對音稿貼入左欄，再編輯右欄結果。</div>
      <div class="grid2 romanization-fields paired-columns"><div class="action-column">${field('海陸客語拼音','sunoSource','', '可從客語字音區帶入或手動貼上',6)}<div class="column-actions"><button class="btn column-action-button" id="translateRomanization" type="button">轉譯對音</button></div></div><div class="action-column">${field('域外對音結果（可編輯）','sunoRomanization',state.sunoRomanization,'可手動修改轉換結果',6)}<div class="column-actions"><button class="btn secondary transfer-button column-action-button" id="copyRomanizationToSunoLyrics" type="button">對音帶到 Suno歌詞</button></div></div></div>
      <div id="romanizationStatus" class="small-note" role="status"></div>
    </section>
    <section class="panel section-panel" id="section-suno" role="tabpanel">
      <div class="panel-head"><div><h2>Suno 提示詞</h2></div><span class="tag">海陸腔</span></div>
      <div id="promptBuilder"><div class="empty">載入客語曲風標籤…</div></div>
      <div class="field"><label for="sunoLyrics">Suno 歌詞（可編輯）</label><textarea id="sunoLyrics" rows="12" placeholder="可由域外對音頁帶入，再自行編修。">${esc(state.sunoLyrics)}</textarea><div class="field-tools"><button class="btn utility-button" type="button" data-clear="sunoLyrics">清空</button><button class="btn utility-button" type="button" data-copy="sunoLyrics">複製</button><button class="btn utility-button" type="button" data-paste="sunoLyrics">貼上</button></div></div>
      <div class="button-row"><a class="btn secondary" href="https://suno.com/discover" target="_blank" rel="noopener noreferrer">前往 Suno</a></div>
    </section>
    <section class="panel section-panel" id="section-collection" role="tabpanel">
      <div class="panel-head"><div><h2>E　創作集錦</h2><p class="muted">保存創作者、歌曲名稱、客語歌詞、拼音與 Suno 提示詞。</p></div><span class="tag">輕量保存</span></div>
      <div class="grid2"><div class="field"><label for="creator">創作者名稱</label><input id="creator" maxlength="120" value="${esc(state.creator)}" placeholder="填寫創作者名稱"></div><div class="field"><label for="title">歌曲名稱</label><input id="title" maxlength="120" value="${esc(state.title)}" placeholder="填寫歌曲名稱"></div></div>
      <div class="button-row"><button class="btn" id="saveWork" type="button">保存到創作集錦</button><button class="btn secondary" id="refreshWorks" type="button">重新載入作品</button></div>
      <div id="worksMessage" class="small-note" role="status"></div>
      <p class="small-note">清單會沿用既有資料；原專案的示範作品可能一併顯示。</p>
      <div id="worksGrid" class="work-grid"><div class="empty">載入作品中…</div></div>
    </section>`;

  const fields = ['poem','topic','mandarin','hakka','pinyin','sunoRomanization','creator','title','dualSubtitle','sunoLyrics'];
  const bind = (id, keyName = id) => { const el = $('#'+id); if (el) { el.value = state[keyName] || ''; el.addEventListener('input', () => { state[keyName] = el.value; save(); }); } };
  fields.forEach(id => bind(id));
  $('#dualLineLength').addEventListener('change', event => { state.dualLineLength = Number(event.target.value); save(); });
  const lyricsHakkaField = $('#hakkaLyrics'), pronunciationHakkaField = $('#hakka');
  lyricsHakkaField.value = state.hakka;
  lyricsHakkaField.addEventListener('input', () => { state.hakka = lyricsHakkaField.value; pronunciationHakkaField.value = state.hakka; save(); });
  pronunciationHakkaField.addEventListener('input', () => { lyricsHakkaField.value = pronunciationHakkaField.value; });
  $('#sunoSource').value = state.pinyin;
  $('#sunoSource').addEventListener('input', e => { state.pinyin = e.target.value; save(); });
  const ttsPlaybackRate = 0.72;
  const workflowBindings = [
    ['wfPoem','poem',['#poem'],'mandarin','#wfStep2Stale'],
    ['wfModernPoem','mandarin',['#mandarin'],null,null],
  ];
  function updateStale(nextKey, noticeSelector) {
    if (!noticeSelector) return;
    const notice = $(noticeSelector);
    notice.hidden = !String(state[nextKey] || '').trim();
  }
  function bindWorkflowField(id, keyName, mirrors, nextKey, noticeSelector) {
    const workflowField = $('#'+id);
    const sync = source => {
      state[keyName] = source.value;
      mirrors.forEach(selector => { const mirror = $(selector); if (mirror && mirror !== source) mirror.value = source.value; });
      save();
      if (keyName === 'hakka' || keyName === 'pinyin') renderDualSubtitles();
      updateStale(nextKey, noticeSelector);
    };
    workflowField.addEventListener('input', () => sync(workflowField));
    mirrors.forEach(selector => { const mirror = $(selector); if (mirror) mirror.addEventListener('input', () => sync(mirror)); });
  }
  workflowBindings.forEach(binding => bindWorkflowField(...binding));
  function showWorkflowMessage(stage, message, isError = false) {
    const box = $('#wfStage'+stage+'Message');
    box.textContent = message;
    box.classList.toggle('is-error', isError);
  }
  async function workflowRequest(url, payload) {
    let response;
    try { response = await fetch(url, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); }
    catch { throw new Error('無法連線至轉換服務，請確認網站服務正常；原有文字未變更。'); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '輸入內容超出服務限制或格式不正確，請修正後重試；原有文字未變更。');
    return data;
  }
  function loadingButton(button, loading, idleLabel) {
    button.disabled = loading;
    button.textContent = loading ? '轉換中，請稍候…' : idleLabel;
  }
  function setWorkflowValue(keyName, value) {
    state[keyName] = value;
    workflowBindings.filter(item => item[1] === keyName).forEach(([id,,mirrors]) => {
      const field = $('#'+id); if (field) field.value = value;
      mirrors.forEach(selector => { const mirror=$(selector); if(mirror) mirror.value=value; });
    });
    save();
  }
  $('#wfPoemCount').textContent = `字數：${[...$('#wfPoem').value].length}`;
  $('#wfPoem').addEventListener('input', () => { $('#wfPoemCount').textContent = `字數：${[...$('#wfPoem').value].length}`; });
  $('#wfSamplePoem').addEventListener('click', () => { $('#wfPoem').value='月落烏啼霜滿天，江楓漁火對愁眠。\n姑蘇城外寒山寺，夜半鐘聲到客船。'; $('#wfPoem').dispatchEvent(new Event('input',{bubbles:true})); showWorkflowMessage(1,'已載入《楓橋夜泊》範例。'); });
  const step1Label='轉譯成新詩';
  $('#wfStep1').addEventListener('click', async () => {
    const poem=$('#wfPoem').value; if(!poem.trim()) return showWorkflowMessage(1,'請先輸入古詩詞內容。',true);
    const button=$('#wfStep1'); loadingButton(button,true,step1Label); showWorkflowMessage(1,'正在轉譯古詩詞…');
    try { const result=await workflowRequest('/api/translate-poem',{poem}); if($('#wfPoem').value!==poem) return showWorkflowMessage(1,'送出後文言詩詞已有修改，已保留目前內容；請重新點擊轉譯。',true); setWorkflowValue('mandarin',result.modernPoem); $('#wfStep2Stale').hidden=true; showWorkflowMessage(1,'新譯詩詞已產生，仍可手動編修。'); }
    catch(error){ showWorkflowMessage(1,error.message,true); } finally { loadingButton(button,false,step1Label); }
  });
  let pronunciationUnits = [];
  function renderDualSubtitles(lines = null, maxLineLength = Number($('#dualLineLength')?.value) || state.dualLineLength || 12) {
    maxLineLength = Math.max(6, Math.min(18, Number.parseInt(maxLineLength, 10) || 12));
    if (lines) pronunciationUnits = lines;
    const hanziLines = $('#hakka').value.split(/\r?\n/);
    const pinyinLines = $('#pinyin').value.split(/\r?\n/);
    const rendered = [];
    const sentenceEnd = /[。！？!?；;]/;
    hanziLines.forEach((raw, lineIndex) => {
      const hanzi = [...raw];
      const py = (pinyinLines[lineIndex] || '').trim().split(/\s+/).map(token => token.replace(/[，,。！？!?；;、]/g,'')).filter(Boolean);
      let groups = [];
      // Use the table's phrase groups when their syllables still match the editable pinyin.
      const units = pronunciationUnits[lineIndex] || [];
      const normalizePinyin = value => value.replace(/[\s，,。！？!?；;、]/g,'');
      const normalizeHanzi = value => value.replace(/[\s]/g,'');
      if (units.length && normalizeHanzi(units.map(unit => unit.hanzi).join('')) === normalizeHanzi(raw) && normalizePinyin(units.filter(unit => !unit.separator).map(unit => unit.pinyin).join(' ')) === normalizePinyin(py.join(' '))) {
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
          if (groupH && count + size > maxLineLength) { groups.push([groupH, groupP]); groupH = ''; groupP = ''; count = 0; }
          groupH += unit.hanzi; groupP += `${groupP ? ' ' : ''}${unit.pinyin}`; count += size;
          if ([...unit.hanzi].some(ch => sentenceEnd.test(ch))) { groups.push([groupH,groupP]); groupH = ''; groupP = ''; count = 0; }
        });
        if (groupH) groups.push([groupH, groupP]);
      } else {
        const isPunctuation = char => /[。！？!?；;，,、]/.test(char);
        const isCountedChar = char => !/\s/.test(char);
        const totalChars = hanzi.filter(char => isCountedChar(char) && !isPunctuation(char)).length;
        let consumedChars = 0, consumedSyllables = 0, cursor = 0;
        groups = [];
        while (cursor < hanzi.length) {
          let end = cursor, lineChars = 0;
          while (end < hanzi.length) {
            const char = hanzi[end];
            const charSize = isCountedChar(char) ? 1 : 0;
            if (lineChars && lineChars + charSize > maxLineLength) break;
            lineChars += charSize;
            end += 1;
            if (sentenceEnd.test(char)) break;
          }
          // Keep punctuation attached to the text before it, even if that adds one character.
          while (end < hanzi.length && /[，,、]/.test(hanzi[end])) {
            if (isCountedChar(hanzi[end])) lineChars += 1;
            end += 1;
          }
          if (end <= cursor) end = cursor + 1;
          const chunk = hanzi.slice(cursor, end);
          const chunkChars = chunk.filter(char => isCountedChar(char) && !isPunctuation(char)).length;
          consumedChars += chunkChars;
          const syllableEnd = consumedChars >= totalChars ? py.length : Math.round(consumedChars / Math.max(totalChars, 1) * py.length);
          groups.push([chunk.join(''), py.slice(consumedSyllables, syllableEnd).join(' ')]);
          consumedSyllables = syllableEnd; cursor = end;
        }
      }
      if (groups.length) rendered.push(groups.map(([h,p]) => `${h}\n${p}`).join('\n'));
    });
    state.dualSubtitle = rendered.join('\n\n');
    if ($('#dualSubtitle')) $('#dualSubtitle').value = state.dualSubtitle;
    save();
  }
  ['hakka','pinyin'].forEach(id => $('#'+id).addEventListener('input', () => renderDualSubtitles()));
  $('#formatSubtitleLines').addEventListener('click', () => {
    renderDualSubtitles(null, Number($('#dualLineLength').value));
    toast(`已依每行 ${$('#dualLineLength').value} 字重新編排雙字幕`);
  });
  document.addEventListener('click', async event => {
    const button = event.target.closest?.('[data-clear],[data-copy],[data-paste]');
    if (!button) return;
    const action = button.dataset.clear ? 'clear' : button.dataset.copy ? 'copy' : 'paste';
    const id = button.dataset[action], target = $('#'+id);
    if (!target) return;
    if (action === 'clear') {
      target.value = ''; target.dispatchEvent(new Event('input',{bubbles:true}));
      if (id === 'wfPoem') showWorkflowMessage(1,'古詩詞已清空。');
      toast('已清空'); return;
    }
    if (action === 'copy') {
      try { await navigator.clipboard.writeText(target.value); toast('已複製'); }
      catch { toast('無法存取剪貼簿，請檢查瀏覽器權限'); }
      return;
    }
    try { target.value=await navigator.clipboard.readText(); target.dispatchEvent(new Event('input',{bubbles:true})); toast('已貼上'); }
    catch { toast('無法讀取剪貼簿，請檢查瀏覽器權限'); }
  });
  $$('[data-play]').forEach(button => button.addEventListener('click', async () => {
    const id=button.dataset.play;
    const input_type=['hakka','hakkaLyrics'].includes(id)?'hanzi':['pinyin','sunoSource','sunoRomanization'].includes(id)?'pinyin':'zh-TW';
    const text=$('#'+id).value.trim();
    if(!text) return toast('請先輸入要朗讀的文字');
    if([...text].length>300) return toast('單次最多朗讀 300 字，請分段朗讀');
    const status=$('#speechStatus'), player=$('#hakkaAudio'); status.textContent='正在請求朗讀…';
    try { const response=await fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,accent:'hailu',input_type})});
      if((response.headers.get('content-type')||'').includes('application/json')) { const message=await response.json(); status.textContent=message.message||'朗讀服務暫不可用。'; return; }
      if(!response.ok) throw new Error(); if(speechUrl) URL.revokeObjectURL(speechUrl); speechUrl=URL.createObjectURL(await response.blob()); player.src=speechUrl; player.playbackRate=ttsPlaybackRate; player.hidden=false; status.textContent='朗讀音訊已產生。'; await player.play();
    } catch { status.textContent='朗讀服務連線失敗，請稍後重試。'; }
  }));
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
  const sectionIds = ['workflow','lyrics','pronunciation','romanization','suno','collection'];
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
  $('#copyToRomanization').addEventListener('click', () => { state.pinyin = $('#pinyin').value; $('#sunoSource').value = state.pinyin; save(); showSection('romanization'); });
  async function api(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
      let message = '服務暫時無法完成，原有文字未變更。';
      try { const data = await response.json(); if (typeof data.detail === 'string') message = data.detail; } catch {}
      throw new Error(message);
    }
    return response.json();
  }
  $('#copyToLyrics').addEventListener('click', () => {
    state.mandarin = $('#wfModernPoem').value; $('#mandarin').value = state.mandarin; save(); showSection('lyrics');
  });
  $('#translateHakka').addEventListener('click', async event => {
    const source = $('#mandarin').value.trim();
    if (!source) return toast('請先輸入新譯詩詞');
    const button = event.currentTarget, label = '轉成海陸客語';
    const status = $('#hakkaTranslationStatus'); loadingButton(button, true, label); status.textContent = '正在透過 GoHakka 翻譯…';
    try {
      const result = await api('/api/translate-to-hakka', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modernPoem:source,dialect:'海陸'})});
      if ($('#mandarin').value.trim() !== source) { status.textContent = '新譯詩詞已在送出後修改，保留原有客語歌詞；請再次轉譯。'; return; }
      state.hakka = result.hakkaLyrics; $('#hakkaLyrics').value = result.hakkaLyrics; $('#hakka').value = result.hakkaLyrics; save(); status.textContent = 'GoHakka 已完成海陸客語翻譯，歌詞仍可手動編輯。';
    } catch (error) { status.textContent = error.message; }
    finally { loadingButton(button, false, label); }
  });
  $('#copyToHakkaPronunciation').addEventListener('click', () => { state.hakka = $('#hakka').value; save(); showSection('pronunciation'); });
  $('#translateRomanization').addEventListener('click', async event => {
    const source = $('#sunoSource').value;
    if (!source.trim()) return toast('請先輸入海陸客語拼音');
    const button = event.currentTarget, label = '轉譯對音';
    const status = $('#romanizationStatus'); loadingButton(button, true, label); status.textContent = '正在依域外對音表轉譯…';
    try {
      const result = await api('/api/pinyin-to-phonetic', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pinyin:source,dialect:'海陸',targetScheme:'table'})});
      if ($('#sunoSource').value !== source) { status.textContent = '客語拼音已在送出後修改；原有域外對音結果未變更，請再次轉譯。'; return; }
      state.sunoRomanization = result.phoneticLyrics; $('#sunoRomanization').value = result.phoneticLyrics; save();
      status.textContent = result.oov?.length ? `已轉譯；未收錄音節保留原文：${result.oov.join('、')}` : '域外對音已完成，可手動編輯結果。';
    } catch (error) { status.textContent = error.message; }
    finally { loadingButton(button, false, label); }
  });
  $('#copyRomanizationToSunoLyrics').addEventListener('click', () => {
    state.sunoLyrics = $('#sunoRomanization').value;
    $('#sunoLyrics').value = state.sunoLyrics;
    save(); showSection('suno'); toast('已帶入 Suno 歌詞，可再自行編修');
  });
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
      lyric_prompt: $('#sunoLyrics').value || $('#sunoRomanization').value || $('#hakka').value,
      style_zh: state.styleZh,
    };
    const form = new FormData(); form.append('payload', JSON.stringify(payload));
    const msg = $('#worksMessage'); msg.textContent = '正在保存…';
    try { await api('/api/works', {method:'POST', body:form}); msg.textContent = '作品已保存。'; toast('已保存到創作集錦'); await loadWorks(); }
    catch { msg.textContent = '保存失敗，請確認服務已啟動後重試。'; }
  });
  showSection(state.section, false);
})();
