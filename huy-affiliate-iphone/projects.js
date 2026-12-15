'use strict';
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.HAProjects = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const STEPS = [
    { id: 'input', label: 'Nhập sản phẩm/ảnh' },
    { id: 'gemini', label: 'Gemini phân tích + viết' },
    { id: 'meta', label: 'Chuẩn bị Meta AI' },
    { id: 'clip', label: 'Nhập clip Meta AI' },
    { id: 'export', label: 'Dựng/xuất 10–20s' },
    { id: 'package', label: 'Gói đăng bài ZIP' }
  ];
  const MAX_PROJECTS = 12;

  function nowIso() { return new Date().toISOString(); }
  function newId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function emptySteps() {
    const steps = {};
    for (const s of STEPS) steps[s.id] = { state: 'pending', note: '', at: '' };
    return steps;
  }
  function createProject(seed) {
    const p = {
      id: newId(),
      title: '',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      input: { link: '', productName: '', price: '', commission: '', details: '', command: '', seconds: 15, quality: 1080 },
      content: null,
      metaPrompt: '',
      clipMeta: null,
      exportMeta: null,
      steps: emptySteps()
    };
    if (seed && typeof seed === 'object') {
      if (seed.title) p.title = String(seed.title).slice(0, 120);
      if (seed.input) Object.assign(p.input, seed.input);
    }
    return p;
  }
  function setStep(project, stepId, state, note) {
    if (!project.steps[stepId]) project.steps[stepId] = { state: 'pending', note: '', at: '' };
    project.steps[stepId] = { state, note: String(note || '').slice(0, 300), at: nowIso() };
    project.updatedAt = nowIso();
    return project;
  }
  // Sau reload, bước đang "doing" nghĩa là bị gián đoạn (Safari tải lại/khóa máy).
  function recoverInterrupted(project) {
    let changed = false;
    for (const s of STEPS) {
      const st = project.steps && project.steps[s.id];
      if (st && st.state === 'doing') {
        st.state = 'error';
        st.note = 'Bị gián đoạn do app tải lại. Bấm làm lại bước này.';
        st.at = nowIso();
        changed = true;
      }
    }
    return changed;
  }
  function progress(project) {
    const done = STEPS.filter(s => project.steps[s.id] && project.steps[s.id].state === 'done').length;
    const current = STEPS.find(s => !project.steps[s.id] || project.steps[s.id].state !== 'done');
    return { done, total: STEPS.length, currentStep: current ? current.id : '', currentLabel: current ? current.label : 'Hoàn thành' };
  }
  function projectTitle(project) {
    return (project.title || (project.content && project.content.productName) || project.input.productName || 'Project chưa đặt tên').slice(0, 80);
  }
  // Hàng đợi: project chưa xong xếp trước theo thứ tự tạo, project xong xuống cuối.
  function queueOrder(projects) {
    return [...projects].sort((a, b) => {
      const pa = progress(a), pb = progress(b);
      const aDone = pa.done === pa.total ? 1 : 0, bDone = pb.done === pb.total ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
  }
  // Bản JSON an toàn để đưa vào ZIP/sao lưu: không key/token, không media.
  function sanitizeForExport(project) {
    const clone = JSON.parse(JSON.stringify(project, (k, v) => {
      if (/key|token|secret|password/i.test(k)) return undefined;
      return v;
    }));
    delete clone.imageBlob;
    delete clone.videoBlob;
    clone.exportedAt = nowIso();
    clone.app = 'Huy Affiliate Studio iPhone v2.0';
    return clone;
  }
  function scheduleText(content) {
    const rows = (content && content.schedule) || [];
    if (!rows.length) return 'Chưa có gợi ý lịch đăng. Thử đăng khung 11h30–13h hoặc 19h–21h và xem số liệu thật của kênh.';
    return rows.map((r, i) => `${i + 1}. ${r.when}${r.reason ? ' — ' + r.reason : ''}`).join('\n') + '\n(Lịch chỉ là gợi ý thử nghiệm, xem số liệu thật của kênh để chỉnh.)';
  }
  function contentCheckText(content) {
    const c = (content && content.contentCheck) || { ok: true, warnings: [], fixes: [] };
    const lines = [c.ok && !c.warnings.length ? 'Chưa thấy rủi ro rõ ràng. Vẫn phải tự kiểm tra giá/hoa hồng/sản phẩm ghim trước khi đăng.' : 'Có điểm cần xem lại trước khi đăng:'];
    for (const w of c.warnings || []) lines.push('- Rủi ro: ' + w);
    for (const f of c.fixes || []) lines.push('- Cách sửa: ' + f);
    for (const n of (content && content.needsCheck) || []) lines.push('- Cần Huy kiểm tra: ' + n);
    return lines.join('\n');
  }
  return { STEPS, MAX_PROJECTS, createProject, setStep, recoverInterrupted, progress, projectTitle, queueOrder, sanitizeForExport, scheduleText, contentCheckText };
});
