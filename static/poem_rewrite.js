(() => {
  const poemInput = document.querySelector('#poemInput');
  const modernPoem = document.querySelector('#modernPoem');
  const message = document.querySelector('#poemMessage');
  const modernMessage = document.querySelector('#modernMessage');
  const stale = document.querySelector('#modernStale');
  const button = document.querySelector('#translatePoem');
  const count = document.querySelector('#poemCount');
  const storageKey = 'hakkaStudio.v2';
  const sample = '月落烏啼霜滿天，江楓漁火對愁眠。\n姑蘇城外寒山寺，夜半鐘聲到客船。';
  const defaultState = {poem:'', mandarin:''};
  let saved = defaultState;
  try { saved = {...defaultState, ...JSON.parse(localStorage.getItem(storageKey) || '{}')}; } catch {}
  poemInput.value = saved.poem;
  modernPoem.value = saved.mandarin;

  function persist() {
    try {
      const current = JSON.parse(localStorage.getItem(storageKey) || '{}');
      current.poem = poemInput.value;
      current.mandarin = modernPoem.value;
      localStorage.setItem(storageKey, JSON.stringify(current));
    } catch {}
  }
  function updateCount() { count.textContent = `字數：${[...poemInput.value].length}`; }
  function setMessage(node, text, isError = false) {
    node.textContent = text;
    node.classList.toggle('is-error', isError);
  }
  poemInput.addEventListener('input', () => {
    updateCount(); persist();
    stale.hidden = !modernPoem.value.trim();
    if (!message.classList.contains('is-error')) setMessage(message, '');
  });
  modernPoem.addEventListener('input', () => { persist(); setMessage(modernMessage, ''); });
  updateCount();

  document.querySelector('#clearPoem').addEventListener('click', () => {
    poemInput.value = '';
    poemInput.dispatchEvent(new Event('input', {bubbles:true}));
    setMessage(message, '古詩詞已清空。');
  });
  document.querySelector('#samplePoem').addEventListener('click', () => {
    poemInput.value = sample;
    poemInput.dispatchEvent(new Event('input', {bubbles:true}));
    setMessage(message, '已載入《楓橋夜泊》範例。');
  });
  button.addEventListener('click', async () => {
    const source = poemInput.value;
    if (!source.trim()) { setMessage(message, '請先輸入古詩詞內容。', true); return; }
    button.disabled = true;
    button.textContent = '轉譯中，請稍候…';
    setMessage(message, '正在轉譯古詩詞…');
    try {
      let response;
      try {
        response = await fetch('/api/translate-poem', {
          method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({poem:source}),
        });
      } catch {
        throw new Error('無法連線至轉譯服務，請確認網站服務正常；原有文字未變更。');
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : '轉譯服務無法完成轉換；原有文字未變更。');
      if (poemInput.value !== source) throw new Error('送出後古詩詞已有修改，已保留目前內容；請重新點擊轉譯。');
      modernPoem.value = result.modernPoem || '';
      persist();
      stale.hidden = true;
      setMessage(message, '華語新詩已更新，仍可手動編修。');
      setMessage(modernMessage, '');
    } catch (error) {
      setMessage(message, error.message || '轉譯失敗，原有文字未變更。', true);
    } finally {
      button.disabled = false;
      button.textContent = '步驟 1：轉譯成華語新詩 →';
    }
  });
})();
