'use strict';
(function () {
  const WW = window.HAWinWin;
  if (!WW) return;
  const $ = id => document.getElementById(id);
  const KEY = 'ha_winwin_women_fashion_v1';
  let data = load();
  let editingId = '';
  let thumbData = '';

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      return {
        products: Array.isArray(raw.products) ? raw.products.map(WW.normalizeProduct).slice(0, 80) : [],
        daily: raw.daily && typeof raw.daily === 'object' ? raw.daily : {}
      };
    } catch { return { products: [], daily: {} }; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch {
      toast('Bộ nhớ iPhone cho app đã đầy. Huy xuất sao lưu JSON rồi xóa bớt ảnh/sản phẩm cũ.');
      return false;
    }
  }
  function toast(msg, ms = 4200) {
    const e = $('toast'); if (!e) return;
    e.textContent = msg; e.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(() => e.classList.remove('show'), ms);
  }
  function esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function statusLabel(id) { return (WW.STATUSES.find(s => s.id === id) || {}).label || id; }
  function dateLabel(key) {
    if (!key) return 'chưa hẹn';
    const today = WW.todayKey();
    if (key === today) return 'hôm nay';
    if (key === WW.addDays(today, 1)) return 'ngày mai';
    return key.split('-').reverse().join('/');
  }

  function renderDaily() {
    const today = WW.todayKey();
    const row = data.daily[today] || {};
    const progress = WW.dailyProgress(data.daily, today);
    $('wwDate').textContent = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
    $('wwProgressText').textContent = `${progress.done}/${progress.total} việc · ${progress.percent}% · chuỗi ${progress.streak} ngày`;
    $('wwProgressBar').style.width = progress.percent + '%';
    $('wwDailyTasks').innerHTML = WW.DAILY_TASKS.map(t => `
      <label class="wwTask ${row[t.id] ? 'done' : ''}">
        <input type="checkbox" data-ww-task="${t.id}" ${row[t.id] ? 'checked' : ''}>
        <span>${esc(t.label)}</span>
      </label>`).join('');
    document.querySelectorAll('[data-ww-task]').forEach(input => input.onchange = () => {
      const key = WW.todayKey();
      data.daily[key] = { ...(data.daily[key] || {}), [input.dataset.wwTask]: input.checked };
      save(); renderDaily(); renderStats();
      if (WW.dailyProgress(data.daily, key).percent === 100) toast('Xong checklist hôm nay rồi Huy. Mai mở app check tiếp nhé.');
    });
  }

  function renderStats() {
    const scored = data.products.map(p => ({ p, s: WW.scoreProduct(p) }));
    const due = WW.dueProducts(data.products);
    $('wwStatTotal').textContent = data.products.length;
    $('wwStatA').textContent = scored.filter(x => x.s.grade === 'A').length;
    $('wwStatDue').textContent = due.length;
    $('wwStatPosted').textContent = data.products.filter(p => ['posted', 'pinned'].includes(p.status)).length;
    const dueBox = $('wwDueList');
    if (!due.length) {
      dueBox.innerHTML = '<p class="hint">✅ Hôm nay không còn sản phẩm quá hạn check.</p>';
    } else {
      dueBox.innerHTML = '<strong>⏰ Cần check / làm tiếp hôm nay</strong>' + due.slice(0, 6).map(p => {
        const s = WW.scoreProduct(p);
        const action = p.status === 'todo' ? 'check số liệu rồi làm video'
          : p.status === 'making' ? 'hoàn thiện video AI'
          : p.status === 'video' ? 'đăng video'
          : p.status === 'posted' ? 'ghim đúng sản phẩm'
          : 'check lại giá/hoa hồng/tồn kho';
        return `<button type="button" class="wwDueItem" data-ww-focus="${p.id}"><span>[${s.grade} ${s.total}] ${esc(p.name || 'Chưa đặt tên')}</span><small>${action} · hẹn ${dateLabel(p.reminderDate)}</small></button>`;
      }).join('');
      dueBox.querySelectorAll('[data-ww-focus]').forEach(b => b.onclick = () => {
        const card = document.querySelector(`[data-ww-card="${b.dataset.wwFocus}"]`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  function filteredProducts() {
    const q = $('wwSearch').value.trim().toLowerCase();
    const status = $('wwFilterStatus').value;
    const sort = $('wwSort').value;
    let list = data.products.map(p => ({ p, s: WW.scoreProduct(p) }));
    if (q) list = list.filter(x => `${x.p.name} ${x.p.category} ${x.p.details} ${x.p.notes}`.toLowerCase().includes(q));
    if (status !== 'all') list = list.filter(x => x.p.status === status);
    if (sort === 'score') list.sort((a, b) => b.s.total - a.s.total);
    else if (sort === 'commission') list.sort((a, b) => b.s.commissionAmount - a.s.commissionAmount);
    else if (sort === 'due') list.sort((a, b) => String(a.p.reminderDate || '9999').localeCompare(String(b.p.reminderDate || '9999')));
    else list.sort((a, b) => String(b.p.updatedAt).localeCompare(String(a.p.updatedAt)));
    return list;
  }

  function historyHtml(p) {
    if (!p.history.length) return '<p class="hint">Chưa có lịch sử check. Bấm “✓ Check hôm nay” sau khi xác nhận số liệu.</p>';
    const rows = [...p.history].slice(-7).reverse();
    return rows.map((h, i) => {
      const prev = rows[i + 1];
      const delta = prev ? h.score - prev.score : 0;
      return `<div class="wwHistoryRow"><span>${dateLabel(h.date)}</span><strong>${h.score}/100${prev ? ` (${delta >= 0 ? '+' : ''}${delta})` : ''}</strong><small>${WW.money(h.price)} · HH ${WW.money(h.commissionAmount)} · ${h.sold ? Math.round(h.sold).toLocaleString('vi-VN') + ' bán' : 'chưa nhập bán'}</small></div>`;
    }).join('');
  }

  function renderProducts() {
    const list = filteredProducts();
    const box = $('wwProductList');
    if (!data.products.length) {
      box.innerHTML = `<div class="wwEmpty"><span>👗</span><strong>Chưa có sản phẩm nào</strong><p>Dán link, chọn ảnh chụp màn hình hoặc nhập tay sản phẩm thời trang nữ. App chấm điểm ngay, không tự bịa số liệu TikTok.</p><button type="button" class="secondary" id="wwSeed">Nạp 3 sản phẩm xem thử cách chấm</button></div>`;
      $('wwSeed').onclick = seedExamples;
      return;
    }
    if (!list.length) { box.innerHTML = '<p class="hint">Không có sản phẩm khớp bộ lọc.</p>'; return; }
    box.innerHTML = list.map(({ p, s }) => `
      <article class="wwProduct grade${s.grade}" data-ww-card="${p.id}">
        <div class="wwProductTop">
          ${p.thumb ? `<img class="wwThumb" src="${p.thumb}" alt="">` : `<div class="wwThumb wwThumbEmpty">👗</div>`}
          <div class="wwProductMain">
            <div class="wwBadges"><span class="wwGrade">${s.grade} · ${s.total}/100</span><span>${esc(p.category)}</span><span>${esc(statusLabel(p.status))}</span></div>
            <h3>${esc(p.name || 'Chưa đặt tên')}</h3>
            <p>${WW.money(p.price)} · hoa hồng <strong>${WW.money(s.commissionAmount)}</strong>${s.commissionRate ? ` (${s.commissionRate.toFixed(1).replace('.0', '')}%)` : ''}</p>
            <p class="hint">${p.rating ? `⭐ ${p.rating}/5` : 'Chưa nhập đánh giá'} · ${p.sold ? `${Math.round(p.sold).toLocaleString('vi-VN')} đã bán` : 'chưa nhập lượt bán'} · check lại ${dateLabel(p.reminderDate)}</p>
          </div>
        </div>
        <p class="wwVerdict">${esc(s.verdict)}${s.strengths.length ? ` · Mạnh: ${esc(s.strengths.slice(0, 3).join(', '))}` : ''}</p>
        ${s.missing.length ? `<p class="wwMissing">⚠️ Cần Huy xác nhận trong tài khoản: ${esc(s.missing.join(', '))}.</p>` : ''}
        <details class="wwBreakdown"><summary>Xem điểm từng tiêu chí win-win</summary>
          ${s.parts.map(x => `<div class="wwScoreRow"><span>${esc(x.label)}<small>${esc(x.note)}</small></span><strong>${x.score}/${x.max}</strong><i><b style="width:${Math.round(x.score / x.max * 100)}%"></b></i></div>`).join('')}
        </details>
        <details class="wwBreakdown"><summary>Lịch sử check theo ngày (${p.history.length})</summary>${historyHtml(p)}</details>
        <label class="field">Trạng thái video
          <select data-ww-status="${p.id}">${WW.STATUSES.map(x => `<option value="${x.id}" ${x.id === p.status ? 'selected' : ''}>${x.label}</option>`).join('')}</select>
        </label>
        <div class="grid wwActions">
          <button type="button" class="primary wwUse" data-ww-use="${p.id}">🎬 Đưa vào làm video AI</button>
          <button type="button" class="secondary" data-ww-check="${p.id}">✓ Check hôm nay</button>
          <button type="button" class="secondary" data-ww-copy="${p.id}">📋 Copy hook + kịch bản</button>
          <button type="button" class="secondary" data-ww-edit="${p.id}">✏️ Sửa số liệu</button>
          ${p.link ? `<a class="secondary link" href="${esc(p.link)}" target="_blank" rel="noopener">↗️ Mở link sản phẩm</a>` : ''}
          <button type="button" class="secondary" data-ww-delete="${p.id}">🗑️ Xóa</button>
        </div>
      </article>`).join('');

    box.querySelectorAll('[data-ww-status]').forEach(sel => sel.onchange = () => updateProduct(sel.dataset.wwStatus, { status: sel.value }, `Đã chuyển sang: ${statusLabel(sel.value)}`));
    box.querySelectorAll('[data-ww-check]').forEach(b => b.onclick = () => {
      const i = data.products.findIndex(p => p.id === b.dataset.wwCheck); if (i < 0) return;
      data.products[i] = WW.snapshot(data.products[i]); save(); renderAll();
      toast('Đã lưu lịch sử check hôm nay và hẹn ngày check tiếp theo.');
    });
    box.querySelectorAll('[data-ww-edit]').forEach(b => b.onclick = () => fillForm(data.products.find(p => p.id === b.dataset.wwEdit)));
    box.querySelectorAll('[data-ww-delete]').forEach(b => b.onclick = () => {
      const p = data.products.find(x => x.id === b.dataset.wwDelete);
      if (!confirm(`Xóa “${p?.name || 'sản phẩm này'}” khỏi danh sách Win-Win?`)) return;
      data.products = data.products.filter(x => x.id !== b.dataset.wwDelete); save(); renderAll();
    });
    box.querySelectorAll('[data-ww-copy]').forEach(b => b.onclick = async () => {
      const p = data.products.find(x => x.id === b.dataset.wwCopy); if (!p) return;
      const c = WW.contentFor(p);
      await copyText(`HOOK:\n${c.hooks.join('\n')}\n\nKỊCH BẢN:\n${c.script}\n\nCAPTION:\n${c.caption}\n\nLỆNH META AI:\n${c.metaPromptEn}`, 'Đã copy hook, kịch bản, caption và lệnh Meta AI.');
    });
    box.querySelectorAll('[data-ww-use]').forEach(b => b.onclick = () => useForVideo(data.products.find(x => x.id === b.dataset.wwUse)));
  }

  function renderAll() { renderDaily(); renderStats(); renderProducts(); }
  function updateProduct(id, patch, msg) {
    const i = data.products.findIndex(p => p.id === id); if (i < 0) return;
    data.products[i] = WW.normalizeProduct({ ...data.products[i], ...patch });
    save(); renderAll(); if (msg) toast(msg);
  }
  async function copyText(textValue, ok) {
    try { await navigator.clipboard.writeText(textValue); toast(ok); }
    catch { toast('Safari không cho copy tự động. Huy chạm giữ vào nội dung để copy tay nhé.', 6500); }
  }
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function formProduct() {
    return WW.normalizeProduct({
      id: editingId || undefined,
      name: $('wwName').value, link: $('wwLink').value, category: $('wwCategory').value,
      price: $('wwPrice').value, commissionAmount: $('wwCommissionAmount').value, commissionRate: $('wwCommissionRate').value,
      rating: $('wwRating').value, sold: $('wwSold').value, shopRating: $('wwShopRating').value,
      stock: $('wwStock').value, aiFit: $('wwAiFit').value, trend: $('wwTrend').value, returnRisk: $('wwReturnRisk').value,
      status: $('wwStatus').value, reminderDate: $('wwReminder').value,
      details: $('wwDetails').value, notes: $('wwNotes').value, thumb: thumbData,
      createdAt: editingId ? (data.products.find(p => p.id === editingId)?.createdAt || '') : '',
      history: editingId ? (data.products.find(p => p.id === editingId)?.history || []) : [],
      lastCheckedAt: editingId ? (data.products.find(p => p.id === editingId)?.lastCheckedAt || '') : ''
    });
  }
  function previewScore() {
    const p = formProduct(), s = WW.scoreProduct(p);
    $('wwLiveScore').innerHTML = `<strong>${s.grade} · ${s.total}/100 — ${esc(s.verdict)}</strong><span>${s.missing.length ? 'Còn thiếu: ' + esc(s.missing.join(', ')) : 'Đủ số liệu chính để quyết định làm video.'}</span>`;
  }
  function resetForm() {
    editingId = ''; thumbData = '';
    ['wwName', 'wwLink', 'wwPrice', 'wwCommissionAmount', 'wwCommissionRate', 'wwRating', 'wwSold', 'wwShopRating', 'wwDetails', 'wwNotes'].forEach(id => $(id).value = '');
    $('wwCategory').value = 'Đầm / váy'; $('wwStock').value = 'unknown'; $('wwAiFit').value = 'unknown';
    $('wwTrend').value = 'unknown'; $('wwReturnRisk').value = 'unknown'; $('wwStatus').value = 'todo';
    $('wwReminder').value = WW.todayKey(); $('wwShotPreview').hidden = true; $('wwShotPreview').removeAttribute('src');
    $('wwFormTitle').textContent = 'Thêm sản phẩm thời trang nữ';
    $('wwSaveProduct').textContent = '💾 Lưu + chấm điểm Win-Win';
    previewScore();
  }
  function fillForm(p) {
    if (!p) return;
    editingId = p.id; thumbData = p.thumb || '';
    $('wwName').value = p.name; $('wwLink').value = p.link; $('wwCategory').value = p.category;
    $('wwPrice').value = p.price || ''; $('wwCommissionAmount').value = p.commissionAmount || '';
    $('wwCommissionRate').value = p.commissionRate || ''; $('wwRating').value = p.rating || '';
    $('wwSold').value = p.sold || ''; $('wwShopRating').value = p.shopRating || '';
    $('wwStock').value = p.stock; $('wwAiFit').value = p.aiFit; $('wwTrend').value = p.trend;
    $('wwReturnRisk').value = p.returnRisk; $('wwStatus').value = p.status; $('wwReminder').value = p.reminderDate || WW.todayKey();
    $('wwDetails').value = p.details; $('wwNotes').value = p.notes;
    if (thumbData) { $('wwShotPreview').src = thumbData; $('wwShotPreview').hidden = false; }
    $('wwFormTitle').textContent = 'Sửa sản phẩm / cập nhật số liệu';
    $('wwSaveProduct').textContent = '💾 Lưu số liệu mới + chấm lại';
    $('wwFormDetails').open = true; previewScore();
    $('wwFormDetails').scrollIntoView({ behavior: 'smooth' });
  }
  function saveForm() {
    let p = formProduct();
    if (!p.name && !p.link && !thumbData) { toast('Nhập tên, dán link hoặc chọn ảnh chụp sản phẩm trước đã Huy.'); return; }
    if (!p.name) p.name = 'Sản phẩm thời trang nữ chưa đặt tên';
    p = WW.snapshot(p);
    const i = data.products.findIndex(x => x.id === p.id);
    if (i >= 0) data.products[i] = p;
    else {
      if (data.products.length >= 80) { toast('Danh sách đã đủ 80 sản phẩm. Huy xuất sao lưu rồi xóa bớt sản phẩm cũ.'); return; }
      data.products.unshift(p);
    }
    if (!save()) return;
    const s = WW.scoreProduct(p);
    resetForm(); $('wwFormDetails').open = false; renderAll();
    toast(`Đã lưu: ${s.grade} ${s.total}/100 — ${s.verdict}.`);
  }

  async function makeThumb(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 420 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    let quality = 0.78, out = canvas.toDataURL('image/jpeg', quality);
    while (out.length > 180000 && quality > 0.45) { quality -= 0.1; out = canvas.toDataURL('image/jpeg', quality); }
    canvas.width = 0; canvas.height = 0;
    return out;
  }
  async function handleScreenshot(file) {
    if (!file) return;
    try {
      thumbData = await makeThumb(file);
      $('wwShotPreview').src = thumbData; $('wwShotPreview').hidden = false;
      $('wwShotStatus').textContent = 'Đã nhận ảnh chụp. Bấm Gemini đọc ảnh để tự điền số nhìn thấy, hoặc nhập tay rồi lưu.';
      previewScore();
    } catch { toast('Không đọc được ảnh này. Huy chọn ảnh JPG/PNG khác nhé.'); }
  }
  async function extractScreenshot() {
    if (!thumbData) { toast('Chọn ảnh chụp sản phẩm trước đã Huy.'); return; }
    const key = localStorage.getItem('ha_gemini_key') || '';
    if (!key) {
      toast('Chưa lưu Gemini key FREE. Kéo xuống mục Gemini để dán key, hoặc nhập tay số liệu.', 7000);
      document.getElementById('geminiDetails')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const btn = $('wwExtractShot'); btn.disabled = true;
    $('wwShotStatus').textContent = 'Gemini FREE đang đọc chữ/số trong ảnh chụp…';
    try {
      const model = localStorage.getItem('ha_gemini_model') || window.HAGemini.DEFAULT_MODEL;
      const result = await window.HAGemini.extractProductScreenshot({
        key, model, imagePart: { mimeType: 'image/jpeg', data: thumbData.split(',')[1] }
      });
      if (result.name) $('wwName').value = result.name;
      if (WW.CATEGORIES.includes(result.category)) $('wwCategory').value = result.category;
      if (result.price) $('wwPrice').value = result.price;
      if (result.commissionAmount) $('wwCommissionAmount').value = result.commissionAmount;
      if (result.commissionRate) $('wwCommissionRate').value = result.commissionRate;
      if (result.rating) $('wwRating').value = result.rating;
      if (result.sold) $('wwSold').value = result.sold;
      if (result.shopRating) $('wwShopRating').value = result.shopRating;
      if (result.details) $('wwDetails').value = result.details;
      if (result.aiFit) $('wwAiFit').value = result.aiFit;
      $('wwShotStatus').textContent = 'Gemini đã điền phần nhìn thấy trong ảnh. Huy vẫn phải xác nhận giá, hoa hồng, tồn kho/size/màu trong tài khoản TikTok trước khi lưu/làm video.';
      previewScore();
    } catch (e) { $('wwShotStatus').textContent = e.message; }
    finally { btn.disabled = false; }
  }

  function useForVideo(p) {
    if (!p) return;
    const c = WW.contentFor(p);
    updateProduct(p.id, { status: p.status === 'todo' ? 'making' : p.status, reminderDate: WW.todayKey() });
    document.dispatchEvent(new CustomEvent('ha-use-winwin-product', { detail: { product: p, content: c } }));
    toast('Đã đưa sản phẩm xuống studio làm video. Huy chọn ảnh nhân vật mặc đúng đồ rồi qua Gemini/Meta AI.');
  }

  function seedExamples() {
    const examples = [
      { name: 'Áo dài Tết nữ thêu hoa — dữ liệu xem thử', category: 'Áo dài / Tết', price: 299000, commissionRate: 12, rating: 4.8, sold: 18500, shopRating: 4.8, stock: 'full', aiFit: 'excellent', trend: 'hot', returnRisk: 'medium', details: 'Thêu hoa, form ôm nhẹ. Đây là số xem thử, Huy sửa bằng số thật trong tài khoản.' },
      { name: 'Đầm hoa dáng A cạp chun — dữ liệu xem thử', category: 'Đầm / váy', price: 189000, commissionAmount: 17000, rating: 4.7, sold: 9200, shopRating: 4.7, stock: 'enough', aiFit: 'good', trend: 'rising', returnRisk: 'low', details: 'Dáng A, dễ phối giày búp bê. Đây là số xem thử, Huy sửa bằng số thật.' },
      { name: 'Set áo + chân váy kaki — dữ liệu xem thử', category: 'Set bộ nữ', price: 249000, commissionRate: 8, rating: 4.5, sold: 3100, shopRating: 4.6, stock: 'low', aiFit: 'medium', trend: 'steady', returnRisk: 'medium', details: 'Set hai món, cần ảnh rõ để AI không tách bộ. Đây là số xem thử.' }
    ].map(x => WW.snapshot(WW.normalizeProduct(x)));
    data.products = [...examples, ...data.products].slice(0, 80);
    save(); renderAll();
    toast('Đã nạp 3 sản phẩm xem thử. Nhớ sửa thành số thật trước khi quyết định làm video.', 6500);
  }

  function bind() {
    if (!$('wwProductList')) return;
    $('wwCategory').innerHTML = WW.CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('');
    $('wwStatus').innerHTML = WW.STATUSES.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
    $('wwFilterStatus').innerHTML = '<option value="all">Mọi trạng thái</option>' + WW.STATUSES.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
    resetForm(); renderAll();
    ['wwName', 'wwLink', 'wwCategory', 'wwPrice', 'wwCommissionAmount', 'wwCommissionRate', 'wwRating', 'wwSold', 'wwShopRating', 'wwStock', 'wwAiFit', 'wwTrend', 'wwReturnRisk', 'wwDetails'].forEach(id => {
      $(id).addEventListener('input', previewScore); $(id).addEventListener('change', previewScore);
    });
    $('wwSaveProduct').onclick = saveForm;
    $('wwResetForm').onclick = resetForm;
    $('wwChooseShot').onclick = () => $('wwShotInput').click();
    $('wwShotInput').onchange = e => handleScreenshot(e.target.files[0]);
    $('wwExtractShot').onclick = extractScreenshot;
    $('wwSearch').addEventListener('input', renderProducts);
    $('wwFilterStatus').onchange = renderProducts;
    $('wwSort').onchange = renderProducts;
    $('wwReport').onclick = async () => {
      const report = WW.dailyReport(data.products, data.daily);
      await copyText(report, 'Đã copy báo cáo Win-Win hôm nay.');
    };
    $('wwDownloadReport').onclick = () => downloadBlob(new Blob([WW.dailyReport(data.products, data.daily)], { type: 'text/plain;charset=utf-8' }), `bao-cao-winwin-${WW.todayKey()}.txt`);
    $('wwBackup').onclick = () => downloadBlob(new Blob([JSON.stringify({ app: 'Huy Affiliate Win-Win', exportedAt: new Date().toISOString(), ...data }, null, 2)], { type: 'application/json' }), `sao-luu-winwin-${WW.todayKey()}.json`);
    $('wwImport').onclick = () => $('wwImportInput').click();
    $('wwImportInput').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const raw = JSON.parse(await file.text());
        if (!Array.isArray(raw.products)) throw new Error('bad');
        data = { products: raw.products.map(WW.normalizeProduct).slice(0, 80), daily: raw.daily || {} };
        save(); renderAll(); toast('Đã nhập sao lưu Win-Win.');
      } catch { toast('File sao lưu không đúng định dạng Win-Win.'); }
      e.target.value = '';
    };
    document.addEventListener('ha-import-winwin-products', e => {
      const incoming = Array.isArray(e.detail?.products) ? e.detail.products : [];
      let added = 0, updated = 0;
      for (const raw of incoming) {
        const p = WW.snapshot(WW.normalizeProduct(raw));
        const i = data.products.findIndex(x => (raw.tiktokProductId && x.notes?.includes(raw.tiktokProductId)) || (p.link && x.link === p.link) || x.name === p.name);
        if (raw.tiktokProductId) p.notes = `${p.notes} TikTok product ID: ${raw.tiktokProductId}.`;
        if (i >= 0) { data.products[i] = { ...data.products[i], ...p, id: data.products[i].id, status: data.products[i].status, history: p.history }; updated++; }
        else if (data.products.length < 80) { data.products.unshift(p); added++; }
      }
      save(); renderAll();
      toast(`Đã nhập từ TikTok: ${added} sản phẩm mới, cập nhật ${updated} sản phẩm.`);
    });
    // Thu gọn studio video: màn hình đầu chỉ tập trung check Win-Win.
    const queue = $('queueCard');
    if (queue && !$('studioDetails')) {
      const details = document.createElement('details');
      details.id = 'studioDetails'; details.className = 'studioDetails';
      details.innerHTML = '<summary>🎬 Làm video AI từ sản phẩm đã chọn</summary>';
      queue.parentNode.insertBefore(details, queue);
      let node = queue;
      while (node) { const next = node.nextSibling; if (node.nodeType === 1) details.appendChild(node); node = next; }
    }
    document.addEventListener('ha-use-winwin-product', () => { const d = $('studioDetails'); if (d) d.open = true; });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) renderAll(); });
  }
  document.addEventListener('DOMContentLoaded', bind);
})();
