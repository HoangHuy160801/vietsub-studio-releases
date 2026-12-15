'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.HAWinWin = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const CATEGORIES = ['Áo dài / Tết', 'Đầm / váy', 'Áo nữ', 'Quần / chân váy', 'Set bộ nữ', 'Túi / phụ kiện', 'Giày / dép', 'Đồ ở nhà', 'Khác'];
  const STATUSES = [
    { id: 'todo', label: 'Chưa làm video' },
    { id: 'making', label: 'Đang làm video' },
    { id: 'video', label: 'Đã có video' },
    { id: 'posted', label: 'Đã đăng' },
    { id: 'pinned', label: 'Đã ghim sản phẩm' },
    { id: 'skip', label: 'Bỏ qua' }
  ];
  const DAILY_TASKS = [
    { id: 'scan', label: 'Quét 10–20 sản phẩm thời trang nữ mới / đang lên' },
    { id: 'verify', label: 'Xác nhận giá + hoa hồng thật trong tài khoản TikTok' },
    { id: 'stock', label: 'Check tồn kho, đủ size/màu và đánh giá mới' },
    { id: 'pick', label: 'Chốt tối đa 3 sản phẩm điểm A/B dễ làm video AI' },
    { id: 'video', label: 'Làm ít nhất 1 video nhân vật mặc đúng sản phẩm' },
    { id: 'post', label: 'Đăng video, ghim đúng sản phẩm, bật nhãn AI + affiliate' }
  ];

  const clamp = (n, min, max) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
  const text = (v, max = 500) => String(v == null ? '' : v).trim().slice(0, max);
  function parseNumber(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    let s = String(v || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return 0;
    const mult = /k$/.test(s) ? 1000 : /tr$|triệu$/.test(s) ? 1000000 : 1;
    s = s.replace(/k$|tr$|triệu$|đ|vnd|%/g, '');
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
    else s = s.replace(',', '.');
    const n = Number(s.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? n * mult : 0;
  }
  function money(n) {
    n = parseNumber(n);
    return n ? Math.round(n).toLocaleString('vi-VN') + 'đ' : 'chưa nhập';
  }
  function commissionAmount(p) {
    const direct = parseNumber(p && p.commissionAmount);
    if (direct) return direct;
    const price = parseNumber(p && p.price), rate = parseNumber(p && p.commissionRate);
    return price && rate ? price * rate / 100 : 0;
  }
  function commissionRate(p) {
    const rate = parseNumber(p && p.commissionRate);
    if (rate) return rate;
    const price = parseNumber(p && p.price), amount = parseNumber(p && p.commissionAmount);
    return price && amount ? amount / price * 100 : 0;
  }

  // 100 điểm: shop có đơn thật + Huy có hoa hồng đủ tốt + video AI làm đúng đồ.
  function scoreProduct(raw) {
    const p = raw || {};
    const price = parseNumber(p.price), amount = commissionAmount(p), rate = commissionRate(p);
    const rating = parseNumber(p.rating), sold = parseNumber(p.sold), shopRating = parseNumber(p.shopRating);
    const parts = [], missing = [];
    const add = (label, score, max, note) => parts.push({ label, score: Math.round(clamp(score, 0, max) * 10) / 10, max, note });

    let commission = 0;
    if (amount >= 30000) commission = 18; else if (amount >= 20000) commission = 16;
    else if (amount >= 15000) commission = 14; else if (amount >= 10000) commission = 11;
    else if (amount >= 7000) commission = 8; else if (amount > 0) commission = 4;
    if (rate >= 15) commission += 7; else if (rate >= 10) commission += 5.5;
    else if (rate >= 7) commission += 4; else if (rate > 0) commission += 2;
    if (!amount && !rate) missing.push('hoa hồng thật');
    add('Hoa hồng win-win', commission, 25, amount ? `${money(amount)}/đơn${rate ? ` · ${rate.toFixed(1).replace('.0', '')}%` : ''}` : 'Chưa có số hoa hồng');

    let priceScore = 0;
    if (price >= 99000 && price <= 399000) priceScore = 10;
    else if ((price >= 79000 && price < 99000) || (price > 399000 && price <= 599000)) priceScore = 8;
    else if (price > 599000 && price <= 899000) priceScore = 5;
    else if (price > 0) priceScore = 3;
    if (!price) missing.push('giá bán thật');
    add('Giá dễ chốt đơn', priceScore, 10, price ? money(price) : 'Chưa nhập giá');

    let trust = 0;
    if (rating >= 4.8) trust += 9; else if (rating >= 4.7) trust += 8;
    else if (rating >= 4.5) trust += 6; else if (rating >= 4.2) trust += 3.5;
    else if (rating > 0) trust += 1;
    if (shopRating >= 4.8) trust += 3; else if (shopRating >= 4.6) trust += 2.4;
    else if (shopRating >= 4.3) trust += 1.2;
    if (!rating) missing.push('đánh giá sản phẩm');
    add('Đánh giá / uy tín shop', trust, 12, rating ? `${rating}/5${shopRating ? ` · shop ${shopRating}/5` : ''}` : 'Chưa nhập đánh giá');

    let demand = 0;
    if (sold >= 50000) demand = 13; else if (sold >= 20000) demand = 11.5;
    else if (sold >= 10000) demand = 10; else if (sold >= 5000) demand = 8;
    else if (sold >= 1000) demand = 5.5; else if (sold > 0) demand = 3;
    if (!sold) missing.push('lượt bán');
    add('Nhu cầu / bán chạy', demand, 13, sold ? `${Math.round(sold).toLocaleString('vi-VN')} đã bán` : 'Chưa nhập lượt bán');

    const stockMap = { full: 10, enough: 8, low: 3.5, out: 0, unknown: 2 };
    if (!p.stock || p.stock === 'unknown') missing.push('tồn kho/size/màu');
    add('Tồn kho, size, màu', stockMap[p.stock] ?? 2, 10,
      { full: 'Đủ size/màu, tồn tốt', enough: 'Còn hàng khá đủ', low: 'Sắp hết / thiếu size', out: 'Hết hàng', unknown: 'Chưa check tồn' }[p.stock || 'unknown']);

    const aiMap = { excellent: 20, good: 16, medium: 10, hard: 4, unknown: 6 };
    if (!p.aiFit || p.aiFit === 'unknown') missing.push('ảnh rõ toàn bộ trang phục để AI mặc đúng đồ');
    add('Hợp video AI mặc đúng đồ', aiMap[p.aiFit] ?? 6, 20,
      { excellent: 'Ảnh rõ toàn thân, màu/họa tiết dễ giữ đúng', good: 'Ảnh rõ, ít chi tiết khó', medium: 'Có chi tiết dễ lệch', hard: 'Họa tiết/phụ kiện rất dễ sai', unknown: 'Chưa đánh giá ảnh AI' }[p.aiFit || 'unknown']);

    const trendMap = { hot: 5, rising: 4, steady: 3, fading: 1, unknown: 2 };
    add('Đúng mùa / trend', trendMap[p.trend] ?? 2, 5,
      { hot: 'Đang hot', rising: 'Đang lên', steady: 'Ổn định', fading: 'Đang hạ nhiệt', unknown: 'Chưa rõ trend' }[p.trend || 'unknown']);

    const returnMap = { low: 5, medium: 3, high: 0.5, unknown: 2 };
    add('Ít đổi trả / ít lỗi size', returnMap[p.returnRisk] ?? 2, 5,
      { low: 'Rủi ro đổi trả thấp', medium: 'Cần nhắc kỹ size', high: 'Dễ đổi trả/sai size', unknown: 'Chưa rõ đổi trả' }[p.returnRisk || 'unknown']);

    const total = Math.round(parts.reduce((sum, x) => sum + x.score, 0));
    const grade = total >= 80 ? 'A' : total >= 65 ? 'B' : total >= 50 ? 'C' : 'D';
    const verdict = grade === 'A' ? 'Ưu tiên làm video ngay'
      : grade === 'B' ? 'Làm được, check kỹ số liệu trước'
      : grade === 'C' ? 'Chỉ làm khi còn lượt / có góc quay rất tốt'
      : 'Chưa nên làm';
    const strengths = parts.filter(x => x.score / x.max >= 0.8).map(x => x.label);
    const risks = parts.filter(x => x.score / x.max <= 0.35).map(x => x.label);
    return { total, grade, verdict, parts, missing, strengths, risks, commissionAmount: amount, commissionRate: rate };
  }

  function normalizeProduct(raw) {
    const p = raw || {};
    return {
      id: text(p.id, 80) || 'ww' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: text(p.name, 180), link: text(p.link, 1000), category: CATEGORIES.includes(p.category) ? p.category : 'Khác',
      price: parseNumber(p.price), commissionAmount: parseNumber(p.commissionAmount), commissionRate: parseNumber(p.commissionRate),
      rating: clamp(parseNumber(p.rating), 0, 5), sold: Math.max(0, parseNumber(p.sold)), shopRating: clamp(parseNumber(p.shopRating), 0, 5),
      stock: ['full', 'enough', 'low', 'out', 'unknown'].includes(p.stock) ? p.stock : 'unknown',
      aiFit: ['excellent', 'good', 'medium', 'hard', 'unknown'].includes(p.aiFit) ? p.aiFit : 'unknown',
      trend: ['hot', 'rising', 'steady', 'fading', 'unknown'].includes(p.trend) ? p.trend : 'unknown',
      returnRisk: ['low', 'medium', 'high', 'unknown'].includes(p.returnRisk) ? p.returnRisk : 'unknown',
      status: STATUSES.some(s => s.id === p.status) ? p.status : 'todo',
      details: text(p.details, 1500), notes: text(p.notes, 1000), thumb: text(p.thumb, 260000),
      reminderDate: /^\d{4}-\d{2}-\d{2}$/.test(p.reminderDate || '') ? p.reminderDate : '',
      createdAt: text(p.createdAt, 40) || new Date().toISOString(), updatedAt: new Date().toISOString(),
      lastCheckedAt: text(p.lastCheckedAt, 40),
      history: Array.isArray(p.history) ? p.history.slice(-60).map(h => ({
        date: text(h && h.date, 10), score: clamp(parseNumber(h && h.score), 0, 100),
        price: parseNumber(h && h.price), commissionAmount: parseNumber(h && h.commissionAmount),
        rating: clamp(parseNumber(h && h.rating), 0, 5), sold: Math.max(0, parseNumber(h && h.sold)), status: text(h && h.status, 20)
      })).filter(h => /^\d{4}-\d{2}-\d{2}$/.test(h.date)) : []
    };
  }

  function todayKey(date = new Date()) {
    const d = new Date(date); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function addDays(key, days) {
    const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + days); return todayKey(d);
  }
  function snapshot(product, dateKey = todayKey()) {
    const p = normalizeProduct(product), s = scoreProduct(p);
    const row = { date: dateKey, score: s.total, price: p.price, commissionAmount: s.commissionAmount, rating: p.rating, sold: p.sold, status: p.status };
    p.history = [...p.history.filter(h => h.date !== dateKey), row].slice(-60);
    p.lastCheckedAt = new Date().toISOString();
    if (!p.reminderDate || p.reminderDate <= dateKey) {
      p.reminderDate = ['posted', 'pinned', 'skip'].includes(p.status) ? addDays(dateKey, 3) : addDays(dateKey, 1);
    }
    return p;
  }
  function dailyProgress(daily, dateKey = todayKey()) {
    const done = (daily && daily[dateKey]) || {};
    const count = DAILY_TASKS.filter(t => done[t.id]).length;
    let streak = 0, cursor = dateKey;
    while (true) {
      const row = (daily && daily[cursor]) || {};
      if (DAILY_TASKS.every(t => row[t.id])) { streak++; cursor = addDays(cursor, -1); }
      else break;
    }
    return { done: count, total: DAILY_TASKS.length, percent: Math.round(count / DAILY_TASKS.length * 100), streak };
  }
  function dueProducts(products, dateKey = todayKey()) {
    return (products || []).filter(p => p.status !== 'skip' && (!p.reminderDate || p.reminderDate <= dateKey || !p.lastCheckedAt || p.lastCheckedAt.slice(0, 10) < dateKey));
  }

  function contentFor(raw) {
    const p = normalizeProduct(raw), s = scoreProduct(p);
    const name = p.name || 'sản phẩm thời trang nữ này';
    const priceText = p.price ? `Giá Huy cần kiểm tra lại trước khi đăng: ${money(p.price)}.` : 'Giá xem trong giỏ hàng, Huy kiểm tra lại trước khi đăng.';
    const hooks = [
      `Mẫu này lên dáng nhìn gọn hơn hẳn, chị em xem kỹ phần form nè.`,
      `Đừng chốt vội, xem 5 giây mẫu ${name} mặc lên người trước đã.`,
      `Một mẫu dễ mặc đi chơi, đi làm mà không cần phối cầu kỳ.`
    ];
    const script = `Chị em đang tìm một mẫu dễ mặc thì xem ${name} nè. Điểm đáng xem là form dáng, màu sắc và cách phối với giày hoặc túi đơn giản. ${priceText} Nhớ xem kỹ bảng size và màu còn hàng trong giỏ, hợp dáng mình rồi hãy chốt nha.`;
    const caption = `${name} — mẫu dễ phối, xem kỹ form và bảng size trước khi chốt.\nNhân vật minh họa bằng AI · Tiếp thị liên kết\n#thoitrangnu #reviewthoitrang #ootd #tiktokshop`;
    const actionVi = 'Nhân vật nữ trưởng thành mặc đúng nguyên bộ sản phẩm, đứng trước gương cầm điện thoại không che mặt và không che trang phục, xoay nhẹ trái phải, bước một bước, vuốt nhẹ tà áo/váy để thấy form, kết thúc mỉm cười chỉ vào sản phẩm.';
    const metaPromptEn = `Photorealistic vertical 9:16 fashion video, one adult Vietnamese woman wearing the exact outfit from the reference image, identical color, pattern, neckline, sleeves, length and accessories. Mirror-selfie style, phone does not cover her face or outfit. She turns slowly left and right, takes one small step, gently touches the fabric to show the silhouette, then smiles and points to the outfit. Natural body movement, stable face and hands, bright clean room, full outfit visible, no text, no logo, no watermark, no outfit change, no extra person.`;
    return { score: s, hooks, script, caption, hashtags: '#thoitrangnu #reviewthoitrang #ootd #tiktokshop', actionVi, metaPromptEn };
  }

  function dailyReport(products, daily, dateKey = todayKey()) {
    const list = [...(products || [])].map(p => ({ p: normalizeProduct(p), s: scoreProduct(p) })).sort((a, b) => b.s.total - a.s.total);
    const progress = dailyProgress(daily, dateKey);
    const lines = [
      `BÁO CÁO WIN-WIN THỜI TRANG NỮ — ${dateKey}`,
      `Checklist hôm nay: ${progress.done}/${progress.total} (${progress.percent}%) · chuỗi ngày hoàn thành: ${progress.streak}`,
      '', 'TOP SẢN PHẨM NÊN LÀM VIDEO AI:'
    ];
    if (!list.length) lines.push('- Chưa có sản phẩm. Thêm bằng link/ảnh chụp/nhập tay, số liệu xác nhận trong tài khoản TikTok.');
    for (const { p, s } of list.slice(0, 10)) {
      lines.push(`- [${s.grade} ${s.total}/100] ${p.name || 'Chưa đặt tên'} · ${money(p.price)} · hoa hồng ${money(s.commissionAmount)} · ${STATUSES.find(x => x.id === p.status)?.label || p.status}`);
      if (s.missing.length) lines.push(`  Cần xác nhận: ${s.missing.join(', ')}`);
      if (p.link) lines.push(`  Link: ${p.link}`);
    }
    lines.push('', 'Lưu ý: app không tự quét TikTok Shop. Giá, hoa hồng, tồn kho, size/màu phải xác nhận trong tài khoản của Huy trước khi làm/đăng video.');
    return lines.join('\n');
  }

  return { CATEGORIES, STATUSES, DAILY_TASKS, parseNumber, money, commissionAmount, commissionRate, scoreProduct, normalizeProduct, todayKey, addDays, snapshot, dailyProgress, dueProducts, contentFor, dailyReport };
});
