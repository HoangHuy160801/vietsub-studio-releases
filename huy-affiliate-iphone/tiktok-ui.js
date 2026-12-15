'use strict';
(function () {
  const $ = id => document.getElementById(id);
  const BACKEND_KEY = 'ha_tiktok_backend_url';
  const SESSION_KEY = 'ha_tiktok_backend_session';
  let status = null;
  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function toast(msg, ms = 5200) {
    const e = $('toast'); if (!e) return;
    e.textContent = msg; e.classList.add('show'); clearTimeout(toast.t);
    toast.t = setTimeout(() => e.classList.remove('show'), ms);
  }
  function backendUrl() {
    return ($('ttBackendUrl').value.trim() || localStorage.getItem(BACKEND_KEY) || '').replace(/\/+$/, '');
  }
  function setStatus(textValue, kind = '') {
    $('ttStatus').textContent = textValue;
    $('ttStatus').className = 'hint ttStatus ' + kind;
    $('ttSummary').textContent = status?.connected
      ? `🎵 TikTok: đã kết nối${status.profile?.username ? ' @' + status.profile.username : ''}${status.mock ? ' (MOCK test)' : ''}`
      : '🎵 Kết nối TikTok để quét tự động (chưa bắt buộc)';
    $('ttConnect').textContent = status?.connected ? '🔄 Kết nối lại TikTok' : '🎵 Kết nối TikTok';
    $('ttDisconnect').hidden = !status?.connected;
    $('ttScan').disabled = !status?.connected;
    $('ttOrders').disabled = !status?.connected;
  }
  async function api(path, options = {}) {
    const base = backendUrl();
    if (!base) throw new Error('Chưa có địa chỉ backend TikTok. Hiện app chưa quét tự động được; Huy cứ dán link/ảnh chụp/nhập tay ở form Win-Win.');
    let parsed;
    try { parsed = new URL(base); } catch { throw new Error('Địa chỉ backend chưa đúng dạng https://...'); }
    if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
      throw new Error('Backend TikTok phải dùng HTTPS để bảo vệ phiên kết nối.');
    }
    const session = localStorage.getItem(SESSION_KEY) || '';
    let res;
    try {
      res = await fetch(base + path, {
        ...options,
        headers: { 'content-type': 'application/json', ...(session ? { authorization: 'Bearer ' + session } : {}), ...(options.headers || {}) }
      });
    } catch { throw new Error('Không gọi được backend TikTok. Kiểm tra địa chỉ backend và mạng; app vẫn dùng dán link/ảnh chụp/nhập tay được.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Backend TikTok lỗi ${res.status}.`);
    return data;
  }
  async function refreshStatus(showToast = false) {
    if (!backendUrl()) {
      status = null;
      setStatus('Chưa gắn backend + app TikTok được duyệt nên chưa quét TikTok Shop tự động. Đăng nhập TikTok trong app này không tự cho quyền quét; cần ủy quyền Affiliate Creator API chính thức. Hiện dùng dán link, ảnh chụp hoặc nhập tay.', 'warn');
      return null;
    }
    try {
      status = await api('/api/tiktok/status');
      setStatus(status.message + (status.connected ? ' Bấm “Quét thời trang nữ” để lấy sản phẩm open collaboration vào danh sách Win-Win.' : ''), status.connected ? 'ok' : 'warn');
      if (showToast) toast(status.message);
      return status;
    } catch (e) {
      status = null; setStatus(e.message, 'warn');
      if (showToast) toast(e.message, 7000);
      return null;
    }
  }
  async function connect() {
    try {
      localStorage.setItem(BACKEND_KEY, backendUrl());
      const current = await refreshStatus();
      if (!current) return;
      if (!current.configured) {
        toast('Backend chưa có app key/secret/callback được TikTok duyệt nên chưa kết nối/quét tự động được. Huy vẫn thêm sản phẩm bằng link/ảnh chụp.', 8000);
        return;
      }
      const data = await api('/api/tiktok/auth/start', { method: 'POST', body: JSON.stringify({ returnTo: location.href.split('?')[0].split('#')[0] }) });
      location.href = data.authorizationUrl;
    } catch (e) { setStatus(e.message, 'warn'); toast(e.message, 7500); }
  }
  async function handleHandoff() {
    const params = new URLSearchParams(location.search);
    const handoff = params.get('tiktok_handoff');
    if (!handoff) return;
    try {
      const data = await api('/api/tiktok/handoff', { method: 'POST', body: JSON.stringify({ handoff }) });
      localStorage.setItem(SESSION_KEY, data.sessionToken);
      status = data.status;
      toast('Đã kết nối TikTok. Giờ Huy bấm Quét thời trang nữ nhé.');
    } catch (e) { toast(e.message, 7500); }
    params.delete('tiktok_handoff');
    history.replaceState({}, '', location.pathname + (params.toString() ? '?' + params : '') + location.hash);
  }
  async function scan() {
    const btn = $('ttScan'); btn.disabled = true;
    setStatus('Đang quét sản phẩm thời trang nữ open collaboration qua Affiliate Creator API…');
    try {
      const keywords = $('ttKeywords').value.split(',').map(s => s.trim()).filter(Boolean);
      const data = await api('/api/tiktok/products/search', {
        method: 'POST',
        body: JSON.stringify({
          keywords: keywords.length ? keywords : ['thời trang nữ'],
          categoryId: $('ttCategoryId').value.trim(),
          minCommissionRate: Number($('ttMinCommission').value || 7),
          sortField: $('ttSort').value, pageSize: 20
        })
      });
      document.dispatchEvent(new CustomEvent('ha-import-winwin-products', { detail: { products: data.products || [] } }));
      setStatus(`Đã quét ${data.products?.length || 0} sản phẩm${data.mock ? ' MOCK để test' : ''} và đưa vào danh sách Win-Win để chấm điểm. Kiểm tra ảnh/size/màu trước khi làm video AI.`, 'ok');
      document.getElementById('wwProductList')?.scrollIntoView({ behavior: 'smooth' });
    } catch (e) { setStatus(e.message, 'warn'); toast(e.message, 7500); }
    finally { btn.disabled = !status?.connected; }
  }
  async function orders() {
    try {
      const data = await api('/api/tiktok/orders', { method: 'POST', body: JSON.stringify({ days: 30 }) });
      $('ttOrdersResult').innerHTML = `<strong>30 ngày: ${data.totalCount} đơn · ${data.skuCount} SKU</strong><span>Hoa hồng ước tính ${Number(data.estimatedCommission || 0).toLocaleString('vi-VN')}đ · thực nhận ${Number(data.actualCommission || 0).toLocaleString('vi-VN')}đ${data.mock ? ' · MOCK test' : ''}</span>` +
        (data.orders || []).slice(0, 5).map(o => `<small>${esc(o.products.join(', ') || o.id)} · ${esc(o.status)} · ${Number(o.actualCommission || o.estimatedCommission || 0).toLocaleString('vi-VN')}đ</small>`).join('');
    } catch (e) { toast(e.message, 7500); }
  }
  async function bind() {
    if (!$('ttConnect')) return;
    $('ttBackendUrl').value = localStorage.getItem(BACKEND_KEY) || '';
    $('ttSaveBackend').onclick = async () => { localStorage.setItem(BACKEND_KEY, backendUrl()); await refreshStatus(true); };
    $('ttConnect').onclick = connect;
    $('ttDisconnect').onclick = async () => {
      try { await api('/api/tiktok/disconnect', { method: 'POST', body: '{}' }); } catch {}
      localStorage.removeItem(SESSION_KEY); status = null; await refreshStatus(); toast('Đã ngắt kết nối TikTok khỏi app.');
    };
    $('ttScan').onclick = scan;
    $('ttOrders').onclick = orders;
    await handleHandoff();
    await refreshStatus();
  }
  document.addEventListener('DOMContentLoaded', bind);
})();
