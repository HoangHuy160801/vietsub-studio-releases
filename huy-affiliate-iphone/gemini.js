'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.HAGemini = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  // Chỉ model có free tier trên Gemini API (kiểm tra 12/2026 theo trang giá/model của Google).
  // Không đưa model trả phí (Pro trả phí, Veo, Imagen...) vào app để tránh bấm nhầm tốn tiền.
  // Quota free tính theo project Google, không theo key; giới hạn thật xem trong AI Studio.
  const MODELS = [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite · FREE, quota ngày cao nhất (khuyên dùng)', note: 'Nhanh, nhiều lượt/ngày nhất trong nhóm free.' },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash · FREE, viết hay hơn, ít lượt/ngày', note: 'Chất lượng viết tốt hơn nhưng quota ngày thấp hơn Flash-Lite.' },
    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash · FREE', note: 'Dự phòng khi model trên hết quota/lỗi.' },
    { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite · FREE', note: 'Dự phòng nhẹ, nhanh.' }
  ];
  const DEFAULT_MODEL = MODELS[0].id;
  const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

  function isWhitelisted(model) { return MODELS.some(m => m.id === model); }
  function cleanKey(key) { return String(key || '').trim(); }
  function keyLooksValid(key) {
    const k = cleanKey(key);
    // Key AI Studio thường bắt đầu AIza... nhưng Google có thể đổi dạng; chỉ chặn rõ ràng sai.
    return k.length >= 20 && !/\s/.test(k);
  }

  function friendlyError(status, bodyText, model) {
    let detail = '';
    let retrySeconds = 0;
    try {
      const j = JSON.parse(bodyText || '{}');
      detail = (j.error && (j.error.message || j.error.status)) || '';
      const m = /retry in ([\d.]+)s/i.exec(detail) || /"retryDelay"\s*:\s*"([\d.]+)s"/.exec(bodyText || '');
      if (m) retrySeconds = Math.ceil(Number(m[1]));
    } catch { detail = String(bodyText || '').slice(0, 200); }
    const d = detail.toLowerCase();
    const err = (code, message) => { const e = new Error(message); e.code = code; e.status = status; return e; };
    if (status === 429 || /resource_exhausted|quota|rate limit/.test(d)) {
      return err('GEMINI_QUOTA', `Gemini FREE đã hết quota tạm thời cho model ${model}${retrySeconds ? `, thử lại sau khoảng ${retrySeconds} giây` : ''}. Quota tính theo project Google (tạo thêm key cùng project không thêm quota) và thường reset theo ngày giờ Pacific. Huy có thể đổi sang Flash-Lite, chờ reset, hoặc viết tay rồi qua bước Meta AI. App không tự chuyển sang model trả phí.`);
    }
    if (status === 400 && /api key|api_key|invalid.*key/.test(d)) {
      return err('GEMINI_KEY', 'Gemini API key không đúng hoặc đã bị xóa. Huy mở aistudio.google.com/apikey, copy lại key rồi dán vào app. Đừng gửi key qua chat.');
    }
    if (status === 401 || status === 403 || /permission|forbidden|billing|not enabled/.test(d)) {
      return err('GEMINI_FORBIDDEN', 'Key chưa được phép gọi Gemini API (có thể key bị giới hạn sai, project chưa bật Gemini API, hoặc key thuộc project khác). Huy kiểm tra lại key trong Google AI Studio; app chỉ dùng free-tier, không cần bật thanh toán.');
    }
    if (status === 404 || /not found|not supported|is not found/.test(d)) {
      return err('GEMINI_MODEL', `Model ${model} không khả dụng với key/project này (Google có thể đã đổi/giới hạn model free). Huy chọn model FREE khác trong danh sách rồi thử lại.`);
    }
    if (status === 400) {
      return err('GEMINI_BAD_REQUEST', 'Gemini từ chối yêu cầu (nội dung/ảnh có thể quá lớn hoặc không hợp lệ). Huy thử ảnh nhỏ hơn, rút gọn chi tiết sản phẩm rồi bấm lại.');
    }
    if (status >= 500) {
      return err('GEMINI_OVERLOAD', 'Máy chủ Gemini đang quá tải/lỗi tạm thời. Huy chờ ít phút rồi thử lại, hoặc đổi model FREE khác.');
    }
    return err('GEMINI_HTTP', `Gemini trả lỗi ${status || ''}. Huy kiểm tra key, model FREE đã chọn và mạng rồi thử lại.`);
  }

  function buildAnalyzePrompt(input) {
    const lines = [
      'Bạn là trợ lý viết nội dung TikTok affiliate tiếng Việt cho một người bán không lộ mặt, dùng nhân vật AI minh họa.',
      'Nhiệm vụ: phân tích sản phẩm từ thông tin + ảnh (nếu có) và viết trọn gói nội dung đăng bài.',
      'QUY TẮC BẮT BUỘC:',
      '- Không bịa giá, hoa hồng, công dụng, chứng nhận, số lượng đã bán. Chỉ dùng thông tin được cung cấp; thiếu thì để trống hoặc ghi cần kiểm tra.',
      '- Không hứa chữa bệnh, giảm cân thần tốc, cam kết hiệu quả 100%, không dùng từ gây hiểu lầm.',
      '- Link sản phẩm chỉ để tham khảo tên/nguồn; bạn không truy cập được link TikTok/Shopee, đừng giả vờ đã đọc link.',
      '- Nhân vật là người lớn trên 25 tuổi, trang phục kín đáo, lịch sự; prompt video tiếng Anh phải giữ nguyên mặt/trang phục/sản phẩm trong ảnh, chuyển động thật liên tục, dọc 9:16, không chữ/logo/watermark.',
      '- Kịch bản đọc khoảng 12-18 giây, ít chữ trên video: hook đầu + giá/CTA cuối.',
      '- Caption phải có dòng khai báo nhân vật minh họa bằng AI và tiếp thị liên kết.',
      '- Lịch đăng: gợi ý 3 khung giờ đăng trong tuần tới kèm lý do ngắn, ghi rõ chỉ là gợi ý thử nghiệm.',
      '- Kiểm tra nội dung: liệt kê rủi ro vi phạm chính sách TikTok/quảng cáo và cách sửa.',
      '',
      'THÔNG TIN SẢN PHẨM:',
      `- Link: ${input.link || '(không có)'}`,
      `- Tên sản phẩm Huy nhập: ${input.productName || '(chưa nhập, hãy suy ra thận trọng từ ảnh/chi tiết, không chắc thì ghi cần kiểm tra)'}`,
      `- Giá Huy nhập: ${input.price || '(chưa nhập, không được bịa)'}`,
      `- Hoa hồng Huy nhập: ${input.commission || '(chưa nhập)'}`,
      `- Chi tiết thật Huy nhập: ${input.details || '(chưa nhập)'}`,
      `- Hành động nhân vật mong muốn: ${input.command || '(tự đề xuất hành động hợp sản phẩm, có thể là cầm điện thoại trước gương không che mặt/sản phẩm hoặc nhảy trend nhẹ)'}`,
      `- Thời lượng video: ${input.seconds || 15} giây`,
      '',
      'Trả về DUY NHẤT một JSON hợp lệ, không markdown, đúng các khóa:',
      '{"productName":"","category":"","analysis":"","sellingPoints":[],"hooks":["","",""],"script":"","cta":"","caption":"","hashtags":"","metaPromptEn":"","actionVi":"","schedule":[{"when":"","reason":""}],"contentCheck":{"ok":true,"warnings":[],"fixes":[]},"needsCheck":[]}'
    ];
    return lines.join('\n');
  }

  function parseJsonText(text) {
    let t = String(text || '').trim();
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const start = t.indexOf('{'), end = t.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('Gemini trả nội dung không đúng định dạng. Huy bấm phân tích lại; nếu vẫn lỗi, đổi model FREE khác.');
    try { return JSON.parse(t.slice(start, end + 1)); }
    catch { throw new Error('Gemini trả JSON bị cắt/hỏng. Huy bấm phân tích lại; nếu vẫn lỗi, rút gọn chi tiết hoặc đổi model FREE khác.'); }
  }

  function normalizeResult(raw) {
    const s = (v, max = 2000) => String(v == null ? '' : v).trim().slice(0, max);
    const arr = (v, maxItems, maxLen) => (Array.isArray(v) ? v : []).map(x => s(x, maxLen)).filter(Boolean).slice(0, maxItems);
    const check = raw && typeof raw.contentCheck === 'object' && raw.contentCheck ? raw.contentCheck : {};
    return {
      productName: s(raw && raw.productName, 180),
      category: s(raw && raw.category, 80),
      analysis: s(raw && raw.analysis, 1200),
      sellingPoints: arr(raw && raw.sellingPoints, 6, 220),
      hooks: arr(raw && raw.hooks, 3, 220),
      script: s(raw && raw.script, 1200),
      cta: s(raw && raw.cta, 220),
      caption: s(raw && raw.caption, 1500),
      hashtags: s(raw && raw.hashtags, 400),
      metaPromptEn: s(raw && raw.metaPromptEn, 1800),
      actionVi: s(raw && raw.actionVi, 600),
      schedule: (Array.isArray(raw && raw.schedule) ? raw.schedule : []).slice(0, 5).map(x => ({ when: s(x && x.when, 120), reason: s(x && x.reason, 220) })).filter(x => x.when),
      contentCheck: { ok: check.ok !== false, warnings: arr(check.warnings, 8, 300), fixes: arr(check.fixes, 8, 300) },
      needsCheck: arr(raw && raw.needsCheck, 8, 300)
    };
  }

  async function request({ key, model, path, method, body, fetchImpl, signal }) {
    if (!isWhitelisted(model)) {
      const e = new Error(`Model "${model}" không nằm trong danh sách Gemini FREE của app. App chỉ cho dùng model free-tier để tránh phát sinh phí.`);
      e.code = 'GEMINI_MODEL_NOT_WHITELISTED'; throw e;
    }
    if (!keyLooksValid(key)) {
      const e = new Error('Chưa có Gemini API key hợp lệ. Huy lấy key miễn phí ở aistudio.google.com/apikey rồi dán vào mục Gemini FREE trong app.');
      e.code = 'GEMINI_KEY_MISSING'; throw e;
    }
    const doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    if (!doFetch) throw new Error('Thiết bị không hỗ trợ gọi mạng cho Gemini.');
    let res;
    try {
      res = await doFetch(API_BASE + encodeURIComponent(model) + path, {
        method: method || 'GET',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey(key) },
        body: body ? JSON.stringify(body) : undefined,
        signal
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      const err = new Error('Không gọi được Gemini (mạng yếu, Safari chặn, hoặc mất kết nối). Huy kiểm tra Wi-Fi/4G rồi thử lại; nội dung đã nhập vẫn được giữ trong project.');
      err.code = 'GEMINI_NETWORK'; throw err;
    }
    const text = await res.text();
    if (!res.ok) throw friendlyError(res.status, text, model);
    try { return JSON.parse(text); } catch { return {}; }
  }

  // Kiểm tra key + model mà không tốn lượt tạo nội dung (chỉ đọc thông tin model).
  async function checkConnection({ key, model, fetchImpl, signal } = {}) {
    const data = await request({ key, model: model || DEFAULT_MODEL, path: '', method: 'GET', fetchImpl, signal });
    return { ok: true, model: model || DEFAULT_MODEL, displayName: data.displayName || model || DEFAULT_MODEL };
  }

  async function analyze({ key, model, input, imagePart, fetchImpl, signal } = {}) {
    const useModel = model || DEFAULT_MODEL;
    const parts = [{ text: buildAnalyzePrompt(input || {}) }];
    if (imagePart && imagePart.data) {
      parts.push({ inline_data: { mime_type: imagePart.mimeType || 'image/jpeg', data: imagePart.data } });
    }
    const data = await request({
      key, model: useModel, path: ':generateContent', method: 'POST', fetchImpl, signal,
      body: {
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 3072, responseMimeType: 'application/json' }
      }
    });
    const feedback = data.promptFeedback || {};
    if (feedback.blockReason) {
      const e = new Error('Gemini chặn nội dung này vì lý do an toàn. Huy sửa ảnh/chi tiết sản phẩm theo hướng lịch sự, rõ ràng rồi thử lại.');
      e.code = 'GEMINI_SAFETY'; throw e;
    }
    const cand = (data.candidates || [])[0] || {};
    if (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT') {
      const e = new Error('Gemini dừng trả lời vì bộ lọc an toàn. Huy sửa ảnh/lệnh theo hướng kín đáo, lịch sự rồi thử lại.');
      e.code = 'GEMINI_SAFETY'; throw e;
    }
    const text = ((cand.content && cand.content.parts) || []).map(p => p.text || '').join('');
    if (!text.trim()) {
      const e = new Error(cand.finishReason === 'MAX_TOKENS'
        ? 'Gemini trả lời bị cắt vì quá dài. Huy rút gọn chi tiết sản phẩm rồi bấm phân tích lại.'
        : 'Gemini không trả nội dung. Huy thử lại hoặc đổi model FREE khác.');
      e.code = 'GEMINI_EMPTY'; throw e;
    }
    return normalizeResult(parseJsonText(text));
  }

  // Đọc ảnh chụp màn hình sản phẩm để điền form Win-Win. Chỉ lấy chữ/số nhìn thấy,
  // không suy đoán hoa hồng/tồn kho nếu ảnh không hiện rõ.
  async function extractProductScreenshot({ key, model, imagePart, fetchImpl, signal } = {}) {
    if (!imagePart || !imagePart.data) throw new Error('Chọn ảnh chụp sản phẩm trước đã Huy.');
    const prompt = [
      'Đọc ảnh chụp màn hình sản phẩm thời trang nữ TikTok Shop/Shopee.',
      'Chỉ trích xuất thông tin nhìn thấy rõ trong ảnh. Không bịa giá, hoa hồng, lượt bán, đánh giá, tồn kho.',
      'Số tiền trả về dạng số nguyên VND, lượt bán dạng số nguyên, đánh giá dạng số thập phân.',
      'category chỉ chọn một: Áo dài / Tết, Đầm / váy, Áo nữ, Quần / chân váy, Set bộ nữ, Túi / phụ kiện, Giày / dép, Đồ ở nhà, Khác.',
      'aiFit đánh giá ảnh sản phẩm có dễ cho nhân vật AI mặc đúng đồ không: excellent/good/medium/hard/unknown.',
      'Trả DUY NHẤT JSON: {"name":"","category":"Khác","price":0,"commissionAmount":0,"commissionRate":0,"rating":0,"sold":0,"shopRating":0,"details":"","aiFit":"unknown","needsCheck":[]}'
    ].join('\n');
    const data = await request({
      key, model: model || DEFAULT_MODEL, path: ':generateContent', method: 'POST', fetchImpl, signal,
      body: { contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: imagePart.mimeType || 'image/jpeg', data: imagePart.data } }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1200, responseMimeType: 'application/json' } }
    });
    const cand = (data.candidates || [])[0] || {};
    if (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT') throw new Error('Gemini chặn ảnh này vì bộ lọc an toàn. Huy dùng ảnh sản phẩm lịch sự, rõ ràng hơn.');
    const txt = ((cand.content && cand.content.parts) || []).map(p => p.text || '').join('');
    if (!txt.trim()) throw new Error('Gemini không đọc được ảnh chụp. Huy nhập tay các số chính rồi lưu.');
    const raw = parseJsonText(txt);
    const num = v => { const n = Number(String(v || 0).replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0; };
    return {
      name: String(raw.name || '').trim().slice(0, 180), category: String(raw.category || 'Khác').trim(),
      price: num(raw.price), commissionAmount: num(raw.commissionAmount), commissionRate: num(raw.commissionRate),
      rating: Math.min(5, num(raw.rating)), sold: num(raw.sold), shopRating: Math.min(5, num(raw.shopRating)),
      details: String(raw.details || '').trim().slice(0, 1000),
      aiFit: ['excellent', 'good', 'medium', 'hard', 'unknown'].includes(raw.aiFit) ? raw.aiFit : 'unknown',
      needsCheck: Array.isArray(raw.needsCheck) ? raw.needsCheck.map(x => String(x).slice(0, 200)).slice(0, 8) : []
    };
  }

  return { MODELS, DEFAULT_MODEL, API_BASE, isWhitelisted, keyLooksValid, friendlyError, buildAnalyzePrompt, parseJsonText, normalizeResult, checkConnection, analyze, extractProductScreenshot };
});
