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
    workflowDialect: '海陸', workflowAddSunoTags: false, workflowTargetScheme: 'vietnamese',
  };
  let state;
  try { state = {...defaults, ...JSON.parse(localStorage.getItem(key) || '{}')}; }
  catch { state = {...defaults}; }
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
  const field = (label, id, value, placeholder, rows = 5) => `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea><div class="field-tools"><button class="btn secondary" type="button" data-copy="${id}">複製</button><button class="btn secondary" type="button" data-paste="${id}">貼上</button><button class="btn secondary" type="button" data-play="${id}">播放</button></div></div>`;

  root.classList.add('studio-v2');
  root.innerHTML = `
    <div class="hero"><div><div class="eyebrow">HAKKA SONGWRITING · HAILU</div><h1>客韻新唱</h1><p>從華語草稿、海陸客語字音到 Suno 提示詞，逐步整理你的創作。</p></div><span class="tag">海陸腔</span></div>
    <div class="nav-grid" role="tablist" aria-label="創作功能">
      <button type="button" data-tab="workflow"><strong>五階段工作流</strong><small>古詩詞到 Suno 歌詞</small></button>
      <button type="button" data-tab="lyrics"><strong>A　歌詞生成</strong><small>華語草稿與手動編修</small></button>
      <button type="button" data-tab="pronunciation"><strong>B　客語字音轉譯</strong><small>漢字、拼音逐欄修訂</small></button>
      <button type="button" data-tab="romanization"><strong>C　域外對音</strong><small>客語拼音手動整理</small></button>
      <button type="button" data-tab="suno"><strong>D　Suno 提示詞</strong><small>曲風標籤與歌詞範本</small></button>
      <button type="button" data-tab="collection"><strong>E　創作集錦</strong><small>保存與瀏覽創作資料</small></button>
    </div>
    <section class="panel section-panel" id="section-workflow" role="tabpanel">
      <div class="panel-head"><div><h2>五階段古詩詞轉客語 Suno 歌詞</h2><p class="muted">每一階段都可直接編輯；修改上一步不會自動覆蓋下一步。</p></div><span class="tag">逐步編修</span></div>
      <div class="workflow-progress" aria-label="五階段進度">
        <a href="#workflow-stage-1">1. 古詩詞</a><span>→</span><a href="#workflow-stage-2">2. 華語新詩</a><span>→</span><a href="#workflow-stage-3">3. 客語漢字</a><span>→</span><a href="#workflow-stage-4">4. 客語拼音</a><span>→</span><a href="#workflow-stage-5">5. 域外對音</a>
      </div>
      <div class="workflow-grid">
        <article class="workflow-card" id="workflow-stage-1"><h3>階段 1｜古詩詞</h3><label for="wfPoem">古詩詞原文</label><textarea id="wfPoem" rows="5" placeholder="月落烏啼霜滿天，江楓漁火對愁眠。">${esc(state.poem)}</textarea><div class="workflow-tools"><span id="wfPoemCount" class="small-note">字數：0</span><button class="btn secondary small" id="wfClearPoem" type="button">清空</button><button class="btn secondary small" id="wfSamplePoem" type="button">載入範例詩詞</button></div><div id="wfStage1Message" class="workflow-message" aria-live="polite"></div><button class="btn workflow-submit" id="wfStep1" type="button">步驟 1：轉譯成華語新詩 →</button></article>
        <article class="workflow-card" id="workflow-stage-2"><h3>階段 2｜華語新詩</h3><div id="wfStep2Stale" class="workflow-stale" hidden>上一步內容已更新，如需同步請重新點擊轉換按鈕</div><label for="wfModernPoem">華語新詩（可直接貼上或編輯）</label><textarea id="wfModernPoem" rows="7" placeholder="貼上或在此編輯華語新詩">${esc(state.mandarin)}</textarea><div class="workflow-tools"><label>客語腔調 <select id="wfDialect"><option value="海陸">海陸腔</option><option value="四縣">四縣腔</option></select></label><label class="workflow-check"><input id="wfAddTags" type="checkbox"> 轉寫時自動加上 Suno 段落標籤（[Verse 1] / [Chorus]）</label></div><div id="wfStage2Message" class="workflow-message" aria-live="polite"></div><button class="btn workflow-submit" id="wfStep2" type="button">步驟 2：轉成客語漢字歌詞 →</button></article>
        <article class="workflow-card" id="workflow-stage-3"><h3>階段 3｜客語漢字歌詞</h3><div id="wfStep3Stale" class="workflow-stale" hidden>上一步內容已更新，如需同步請重新點擊轉換按鈕</div><label for="wfHakka">客語漢字歌詞（可直接貼上或編輯）</label><textarea id="wfHakka" rows="7" placeholder="可直接貼上客語漢字，或由階段 2 轉寫">${esc(state.hakka)}</textarea><div class="workflow-tools"><button class="btn secondary small" id="wfReadHakka" type="button">🔊 朗讀客語漢字</button><a class="btn secondary small" href="#pronunciation" data-section-link="pronunciation">開啟既有字音區</a></div><div id="wfStage3Message" class="workflow-message" aria-live="polite"></div><button class="btn workflow-submit" id="wfStep3" type="button">步驟 3：轉成客語拼音 →</button></article>
        <article class="workflow-card" id="workflow-stage-4"><h3>階段 4｜客語拼音</h3><div id="wfStep4Stale" class="workflow-stale" hidden>上一步內容已更新，如需同步請重新點擊轉換按鈕</div><label for="wfPinyin">客語拼音（可直接貼上或編輯）</label><textarea id="wfPinyin" rows="7" placeholder="可直接貼上客語拼音，或由階段 3 依既有標音表轉換">${esc(state.pinyin)}</textarea><div class="workflow-tools"><label>域外對音目標 <select id="wfTargetScheme"><option value="vietnamese">越南語國語字（Chữ Quốc ngữ）</option><option value="latin_approx" disabled>通用拉丁近似音（預留）</option></select></label><span class="small-note">沿用既有海陸客語標音表；四縣腔目前無對照表。</span></div><div id="wfStage4Message" class="workflow-message" aria-live="polite"></div><button class="btn workflow-submit" id="wfStep4" type="button">步驟 4：轉成域外對音（Suno 用） →</button></article>
        <article class="workflow-card" id="workflow-stage-5"><h3>階段 5｜域外對音（Suno 演唱用）</h3><div id="wfStep5Stale" class="workflow-stale" hidden>上一步內容已更新，如需同步請重新點擊轉換按鈕</div><label for="wfPhonetic">域外對音歌詞（可直接貼上或編輯）</label><textarea id="wfPhonetic" rows="8" placeholder="可直接貼上域外對音歌詞，或由階段 4 轉換">${esc(state.sunoRomanization)}</textarea><div id="wfStage5Message" class="workflow-message" aria-live="polite"></div><div class="workflow-tools"><button class="btn secondary" id="wfCopySunoLyrics" type="button">一鍵複製 Suno 歌詞</button><button class="btn secondary" id="wfFillSunoLyrics" type="button">帶入下方 Suno 歌詞欄</button><button class="btn secondary" id="wfExportAll" type="button">匯出五階段完整對照檔 (.txt)</button></div></article>
      </div>
    </section>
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
      <div class="field"><label for="sunoLyrics">Suno 歌詞（可編輯）</label><textarea id="sunoLyrics" rows="12" placeholder="可將階段 5 域外對音帶入此處，再自行編修。">${esc(state.sunoLyrics)}</textarea></div>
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
  const syncSource = () => { state.mandarin = $('#sourceMandarin').value; save(); };
  $('#sourceMandarin').value = state.mandarin;
  $('#sourceMandarin').addEventListener('input', syncSource);
  $('#sunoSource').value = state.pinyin;
  $('#sunoSource').addEventListener('input', e => { state.pinyin = e.target.value; save(); });
  const workflowBindings = [
    ['wfPoem','poem',['#poem'],'mandarin','#wfStep2Stale'],
    ['wfModernPoem','mandarin',['#mandarin','#sourceMandarin'],'hakka','#wfStep3Stale'],
    ['wfHakka','hakka',['#hakka'],'pinyin','#wfStep4Stale'],
    ['wfPinyin','pinyin',['#pinyin','#sunoSource'],'sunoRomanization','#wfStep5Stale'],
    ['wfPhonetic','sunoRomanization',['#sunoRomanization'],null,null],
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
  $$('.workflow-progress a').forEach(link => link.addEventListener('click', event => {
    event.preventDefault(); document.querySelector(link.getAttribute('href'))?.scrollIntoView({behavior:'smooth',block:'start'});
  }));
  const dialectSelect = $('#wfDialect'); dialectSelect.value = ['海陸','四縣'].includes(state.workflowDialect) ? state.workflowDialect : '海陸';
  dialectSelect.addEventListener('change', () => { state.workflowDialect = dialectSelect.value; save(); updateStale('hakka','#wfStep3Stale'); });
  const addTagsCheckbox = $('#wfAddTags'); addTagsCheckbox.checked = Boolean(state.workflowAddSunoTags);
  addTagsCheckbox.addEventListener('change', () => { state.workflowAddSunoTags = addTagsCheckbox.checked; save(); updateStale('hakka','#wfStep3Stale'); });
  const targetSelect = $('#wfTargetScheme'); targetSelect.value = state.workflowTargetScheme === 'latin_approx' ? 'vietnamese' : (state.workflowTargetScheme || 'vietnamese');
  targetSelect.addEventListener('change', () => { state.workflowTargetScheme = targetSelect.value; save(); updateStale('sunoRomanization','#wfStep5Stale'); });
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
  $('#wfClearPoem').addEventListener('click', () => { $('#wfPoem').value=''; $('#wfPoem').dispatchEvent(new Event('input',{bubbles:true})); showWorkflowMessage(1,'古詩詞已清空。'); });
  $('#wfSamplePoem').addEventListener('click', () => { $('#wfPoem').value='月落烏啼霜滿天，江楓漁火對愁眠。\n姑蘇城外寒山寺，夜半鐘聲到客船。'; $('#wfPoem').dispatchEvent(new Event('input',{bubbles:true})); showWorkflowMessage(1,'已載入《楓橋夜泊》範例。'); });
  const step1Label='步驟 1：轉譯成華語新詩 →';
  $('#wfStep1').addEventListener('click', async () => {
    const poem=$('#wfPoem').value; if(!poem.trim()) return showWorkflowMessage(1,'請先輸入古詩詞內容。',true);
    const button=$('#wfStep1'); loadingButton(button,true,step1Label); showWorkflowMessage(1,'正在轉譯古詩詞…');
    try { const result=await workflowRequest('/api/translate-poem',{poem}); if($('#wfPoem').value!==poem) return showWorkflowMessage(1,'送出後古詩詞已有修改，已保留目前內容；請重新點擊轉換。',true); setWorkflowValue('mandarin',result.modernPoem); $('#wfStep2Stale').hidden=true; updateStale('hakka','#wfStep3Stale'); showWorkflowMessage(1,'華語新詩已送至階段 2，仍可手動編修。'); }
    catch(error){ showWorkflowMessage(1,error.message,true); } finally { loadingButton(button,false,step1Label); }
  });
  const step2Label='步驟 2：轉成客語漢字歌詞 →';
  $('#wfStep2').addEventListener('click', async () => {
    const modernPoem=$('#wfModernPoem').value; if(!modernPoem.trim()) return showWorkflowMessage(2,'請先輸入華語新詩內容。',true);
    const dialect=dialectSelect.value, addSunoTags=addTagsCheckbox.checked;
    const button=$('#wfStep2'); loadingButton(button,true,step2Label); showWorkflowMessage(2,'正在轉寫客語歌詞…');
    try { const result=await workflowRequest('/api/translate-to-hakka',{modernPoem,dialect,addSunoTags}); if($('#wfModernPoem').value!==modernPoem) return showWorkflowMessage(2,'送出後華語新詩已有修改，已保留目前內容；請重新點擊轉換。',true); setWorkflowValue('hakka',result.hakkaLyrics); $('#wfStep3Stale').hidden=true; updateStale('pinyin','#wfStep4Stale'); showWorkflowMessage(2,`客語漢字歌詞已送至階段 3（${dialect}腔），仍可手動校訂。`); }
    catch(error){ showWorkflowMessage(2,error.message,true); } finally { loadingButton(button,false,step2Label); }
  });
  const step3Label='步驟 3：轉成客語拼音 →';
  $('#wfStep3').addEventListener('click', async () => {
    if(dialectSelect.value!=='海陸') return showWorkflowMessage(3,'目前既有標音表僅支援海陸腔。請改選海陸腔轉換，或直接編輯階段 4 拼音。',true);
    const text=$('#wfHakka').value; if(!text.trim()) return showWorkflowMessage(3,'請先輸入客語漢字歌詞。',true);
    const button=$('#wfStep3'); loadingButton(button,true,step3Label); showWorkflowMessage(3,'正在使用既有海陸標音表查表…');
    try { const result=await workflowRequest('/api/hailu/hanzi-to-pinyin',{text}); if($('#wfHakka').value!==text) return showWorkflowMessage(3,'送出後客語漢字已有修改，已保留目前內容；請重新點擊轉換。',true); if(!result.dictionary?.entries) throw new Error('海陸客語標音表尚未載入，階段 4 原有內容未變更。'); setWorkflowValue('pinyin',result.lines.join('\n')); renderDualSubtitles(result.units || []); $('#wfStep4Stale').hidden=true; updateStale('sunoRomanization','#wfStep5Stale'); const notes=[]; if(result.oov?.length)notes.push(`未收錄字保留原字：${result.oov.join('、')}`); if(result.alignment_warnings?.length)notes.push(`有 ${result.alignment_warnings.length} 個詞條以整詞對應，請校對。`); showWorkflowMessage(3,notes.length?`拼音已送至階段 4。${notes.join(' ')}`:'拼音已送至階段 4，仍可手動校對。'); }
    catch(error){ showWorkflowMessage(3,error.message,true); } finally { loadingButton(button,false,step3Label); }
  });
  const step4Label='步驟 4：轉成域外對音（Suno 用） →';
  $('#wfStep4').addEventListener('click', async () => {
    const pinyin=$('#wfPinyin').value; if(!pinyin.trim()) return showWorkflowMessage(4,'請先輸入客語拼音。',true);
    const dialect=dialectSelect.value, targetScheme=targetSelect.value;
    const button=$('#wfStep4'); loadingButton(button,true,step4Label); showWorkflowMessage(4,'正在轉換域外對音…');
    try { const result=await workflowRequest('/api/pinyin-to-phonetic',{pinyin,dialect,targetScheme}); if($('#wfPinyin').value!==pinyin) return showWorkflowMessage(4,'送出後客語拼音已有修改，已保留目前內容；請重新點擊轉換。',true); setWorkflowValue('sunoRomanization',result.phoneticLyrics); $('#wfStep5Stale').hidden=true; showWorkflowMessage(4,'域外對音已送至階段 5，仍可手動微調。'); }
    catch(error){ showWorkflowMessage(4,error.message,true); } finally { loadingButton(button,false,step4Label); }
  });
  $('#wfReadHakka').addEventListener('click', () => $('#readHakka').click());
  $('#wfCopySunoLyrics').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#wfPhonetic').value); showWorkflowMessage(5,'已複製階段 5 歌詞。'); }
    catch { const field=$('#wfPhonetic'); field.select(); document.execCommand('copy'); showWorkflowMessage(5,'已複製階段 5 歌詞。'); }
  });
  $('#wfFillSunoLyrics').addEventListener('click', () => {
    const lyrics=$('#sunoLyrics');
    lyrics.value=$('#wfPhonetic').value; lyrics.dispatchEvent(new Event('input',{bubbles:true})); showWorkflowMessage(5,'已帶入下方 Suno 歌詞欄。');
  });
  $('#wfExportAll').addEventListener('click', () => {
    const sections=[['階段 1｜古詩詞',$('#wfPoem').value],['階段 2｜華語新詩',$('#wfModernPoem').value],['階段 3｜客語漢字歌詞',$('#wfHakka').value],['階段 4｜客語拼音',$('#wfPinyin').value],['階段 5｜域外對音',$('#wfPhonetic').value]];
    const body=sections.map(([title,text])=>`${title}\n${'='.repeat(title.length)}\n${text}`).join('\n\n');
    const url=URL.createObjectURL(new Blob(['\uFEFF'+body],{type:'text/plain;charset=utf-8'})); const anchor=document.createElement('a'); anchor.href=url; anchor.download='客韻新唱_五階段對照.txt'; anchor.click(); URL.revokeObjectURL(url); showWorkflowMessage(5,'已匯出五階段完整對照檔。');
  });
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
