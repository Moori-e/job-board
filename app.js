'use strict';
const C = window.JobBoardCore;
const STORAGE_KEY = 'job-board-pwa-v1';
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

const JSON_EXAMPLE = {
  jobs: [{
    id: 'job-example-1', company: 'شركة مثال', title: 'محلل نظم', city: 'الرياض',
    url: 'https://example.com/job/1', source: 'LinkedIn', postedDate: '2026-12-19',
    advertisedSalary: '', expectedSalary: '', status: 'pending_approval',
    requirements: 'SQL وPower BI', note: '', appliedDate: ''
  }],
  emails: [{
    id: 'email-example-1', company: 'شركة مثال', subject: 'تأكيد استلام الطلب',
    date: '2026-12-19', type: 'تأكيد تقديم', status: 'بانتظار رد',
    url: 'https://mail.example.com/message/1', note: '', jobId: 'job-example-1'
  }]
};

function defaultState() {
  return {
    version: 1, jobs: [], emails: [], generalNotes: '',
    settings: { theme: 'system', reminderEnabled: true, reminderTime: '18:00', lastReminderDate: '' }
  };
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const state = { ...defaultState(), ...parsed };
    state.settings = { ...defaultState().settings, ...(parsed.settings || {}) };
    state.jobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
    state.emails = Array.isArray(parsed.emails) ? parsed.emails : [];
    return state;
  } catch (_) { return defaultState(); }
}
let state = loadState();
let currentView = 'home';
let lastView = 'home';
let showFollowUps = false;

function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function toast(message) {
  const el = $('toast'); el.textContent = message; el.hidden = false;
  clearTimeout(toast._timer); toast._timer = setTimeout(() => { el.hidden = true; }, 4500);
}
function statusLabel(job) { return C.STATUS_LABELS[job.status] || job.status || 'غير محدد'; }
function jobById(id) { return state.jobs.find((j) => j.id === id); }

function applyTheme() {
  const pref = state.settings.theme || 'system';
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('themeSelect').value = pref;
  $('themeToggle').textContent = pref === 'system' ? '◐' : (pref === 'dark' ? '☾' : '☀');
  $('themeToggle').title = 'المظهر: ' + ({system:'حسب النظام', light:'نهاري', dark:'ليلي'}[pref]);
}
window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

function showView(view) {
  if (view !== 'settings') lastView = view;
  currentView = view;
  ['home','jobs','approvals','stats','emails','settings'].forEach((name) => {
    $('view-' + name).hidden = name !== view;
  });
  document.querySelectorAll('.bottom-nav button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  window.scrollTo({ top: 0 });
  render();
}

function jobCard(job, actionsHtml) {
  const days = C.daysSince(job.appliedDate);
  return `<article class="job-card">
    <h3>${esc(job.title)} ${job.note ? '<span class="note-dot" title="توجد ملاحظة">●</span>' : ''}</h3>
    <div class="meta">
      ${esc(job.company)}${job.city ? ' — ' + esc(job.city) : ''}<br>
      المصدر: ${esc(C.normalizeSource(job.source))} · <span class="pill">${esc(statusLabel(job))}</span>
      ${job.advertisedSalary ? '<br>الراتب المعلن: ' + esc(job.advertisedSalary) : ''}
      ${job.expectedSalary ? '<br>الراتب المتوقع: ' + esc(job.expectedSalary) : ''}
      ${job.appliedDate ? `<br>تاريخ التقديم: ${esc(job.appliedDate)}${days !== null ? ' · منذ ' + days + ' يوم' : ''}` : ''}
    </div>
    ${actionsHtml || `<div class="row" style="margin-top:10px">
      <button class="btn outline grow" data-action="details" data-id="${esc(job.id)}">التفاصيل</button>
      ${job.url ? `<a class="btn outline grow" href="${esc(job.url)}" target="_blank" rel="noopener">فتح الإعلان</a>` : ''}
    </div>`}
  </article>`;
}

function renderHome() {
  const counts = C.dashboardCounts(state.jobs);
  $('countDiscovered').textContent = counts.discovered;
  $('countAwaiting').textContent = counts.awaiting;
  $('countApplied').textContent = counts.applied;
  $('countInterviews').textContent = counts.interviews;
  $('onboarding').hidden = state.jobs.length > 0 || state.emails.length > 0;
  if (document.activeElement !== $('generalNotes')) $('generalNotes').value = state.generalNotes || '';

  const due = C.followUpDue(state.jobs);
  const alert = $('followUpAlert');
  alert.hidden = due.length === 0;
  alert.textContent = due.length ? `متابعة مستحقة: ${due.length} تقديم مرّت عليه 7 أيام أو أكثر دون رد — اضغط للعرض` : '';
  $('followUpList').innerHTML = showFollowUps && due.length
    ? '<div class="stack">' + due.map((j) => jobCard(j)).join('') + '</div>' : '';

  const latest = [...state.jobs]
    .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))
    .slice(0, 8);
  $('latestUpdates').innerHTML = latest.length ? latest.map((j) => jobCard(j)).join('')
    : '<div class="card empty">لا تحديثات بعد.</div>';
}

function renderJobs() {
  const cities = [...new Set(state.jobs.map((j) => j.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ar'));
  const citySelect = $('cityFilter');
  const selectedCity = citySelect.value;
  citySelect.innerHTML = '<option value="">كل المدن</option>' + cities.map((c) => `<option>${esc(c)}</option>`).join('');
  citySelect.value = cities.includes(selectedCity) ? selectedCity : '';

  const statusSelect = $('statusFilter');
  const selectedStatus = statusSelect.value;
  statusSelect.innerHTML = '<option value="">كل الحالات</option>' +
    Object.entries(C.STATUS_LABELS).map(([v,l]) => `<option value="${v}">${l}</option>`).join('');
  statusSelect.value = selectedStatus;

  const q = $('jobSearch').value.trim().toLowerCase();
  const filtered = state.jobs.filter((job) => {
    const haystack = [job.company, job.title, job.city].join(' ').toLowerCase();
    return (!q || haystack.includes(q)) &&
      (!citySelect.value || job.city === citySelect.value) &&
      (!statusSelect.value || job.status === statusSelect.value);
  });
  $('jobsList').innerHTML = filtered.length ? filtered.map((j) => jobCard(j)).join('')
    : '<div class="card empty">لا وظائف مطابقة. أضف وظيفة أو استورد تحديثات JSON من الإعدادات.</div>';
}

function renderApprovals() {
  const pending = state.jobs.filter(C.isPending);
  const decided = state.jobs.filter((j) => j.decision === 'approved' || j.decision === 'rejected');
  $('approveAllBtn').disabled = $('rejectAllBtn').disabled = pending.length === 0;
  $('pendingList').innerHTML = pending.length ? pending.map((job) => jobCard(job, `
    <div class="row" style="margin-top:10px">
      <button class="btn primary grow" data-action="approve" data-id="${esc(job.id)}">اعتماد</button>
      <button class="btn outline grow" data-action="reject" data-id="${esc(job.id)}">رفض</button>
      <button class="btn outline" data-action="details" data-id="${esc(job.id)}">التفاصيل</button>
    </div>`)).join('') : '<div class="card empty">لا وظائف بانتظار اعتمادك.</div>';
  $('decidedList').innerHTML = decided.length ? decided.map((job) => jobCard(job, `
    <div class="row" style="margin-top:10px">
      <span class="pill">${job.decision === 'approved' ? 'معتمدة' : 'مرفوضة'}</span>
      <button class="btn outline grow" data-action="undo" data-id="${esc(job.id)}">التراجع عن القرار</button>
    </div>`)).join('') : '<div class="card empty">لا قرارات سابقة.</div>';
}

function renderStats() {
  const rows = C.sourceStats(state.jobs);
  const maxDiscovered = Math.max(1, ...rows.map((r) => r.discovered));
  const maxApplied = Math.max(0, ...rows.map((r) => r.applied));
  const mostDiscovered = Math.max(0, ...rows.map((r) => r.discovered));
  $('sourceStats').innerHTML = rows.length ? rows.map((row) => `
    <article class="card ${row.applied === maxApplied && maxApplied > 0 ? 'highlight' : ''}">
      <div class="row between"><strong>${esc(row.source)}</strong><span>${row.applicationRate}% تقديم</span></div>
      <div class="meta">مكتشفة: ${row.discovered} · تم التقديم: ${row.applied}
      ${row.applied === maxApplied && maxApplied > 0 ? ' · <strong>الأكثر تقديمًا منه</strong>' : ''}
      ${row.discovered === mostDiscovered && mostDiscovered > 0 ? ' · <strong>الأكثر اكتشافًا</strong>' : ''}</div>
      <div class="bar" aria-hidden="true"><i style="width:${Math.round(row.discovered / maxDiscovered * 100)}%"></i></div>
    </article>`).join('') : '<div class="card empty">لا بيانات بعد.</div>';

  const dist = (rows2) => rows2.length
    ? rows2.map((r) => `<div class="row between"><span>${esc(r.label)}</span><strong>${r.count}</strong></div>`).join('')
    : '<span class="muted">لا بيانات بعد.</span>';
  $('cityStats').innerHTML = dist(C.distribution(state.jobs, 'city'));
  $('statusStats').innerHTML = dist(C.distribution(state.jobs, 'status'));

  const applied = state.jobs.filter(C.isApplied);
  const responses = applied.filter((j) => ['viewed','interview','declined','offer'].includes(j.status)).length;
  const interviews = applied.filter((j) => j.status === 'interview' || j.status === 'offer').length;
  $('rates').innerHTML = applied.length
    ? `<strong>نسبة الردود:</strong> ${Math.round(responses / applied.length * 100)}% (${responses} من ${applied.length})<br>
       <strong>نسبة المقابلات:</strong> ${Math.round(interviews / applied.length * 100)}% (${interviews} من ${applied.length})`
    : '<span class="muted">نسب الردود والمقابلات تظهر بعد وجود تقديمات.</span>';
}

function renderEmails() {
  const emails = [...state.emails].sort((a,b)=>String(b.date||b.updatedAt||'').localeCompare(String(a.date||a.updatedAt||'')));
  $('emailsList').innerHTML = emails.length ? emails.map((email) => `
    <article class="email-card">
      <h3>${esc(email.subject || 'بدون موضوع')}</h3>
      <div class="meta">${esc(email.company)}${email.date ? ' · ' + esc(email.date) : ''}<br>
      النوع: ${esc(email.type)} · <span class="pill">${esc(email.status)}</span>
      ${email.note ? '<br>ملاحظة: ' + esc(email.note) : ''}</div>
      <div class="row" style="margin-top:10px;flex-wrap:wrap">
        ${email.url ? `<a class="btn primary grow" href="${esc(email.url)}" target="_blank" rel="noopener">فتح الإيميل</a>` : ''}
        <a class="btn outline grow" href="mailto:">فتح تطبيق الإيميل</a>
        <button class="btn outline" data-action="edit-email" data-id="${esc(email.id)}">تعديل</button>
      </div>
    </article>`).join('') : '<div class="card empty">لا سجلات إيميل بعد.</div>';
}

function renderSettings() {
  $('reminderEnabled').checked = Boolean(state.settings.reminderEnabled);
  $('reminderTime').value = state.settings.reminderTime || '18:00';
  $('jsonExample').textContent = JSON.stringify(JSON_EXAMPLE, null, 2);
  applyTheme();
}

function render() {
  const pending = state.jobs.filter(C.isPending).length;
  $('pendingBadge').hidden = pending === 0;
  $('pendingBadge').textContent = pending;
  renderHome(); renderJobs(); renderApprovals(); renderStats(); renderEmails(); renderSettings();
}

/* ---------- Job form / details ---------- */
function fillStatusOptions(select, value) {
  select.innerHTML = Object.entries(C.STATUS_LABELS).map(([v,l])=>`<option value="${v}">${l}</option>`).join('');
  select.value = value || 'pending_approval';
}
function openJobForm(job) {
  $('jobFormTitle').textContent = job ? 'تعديل وظيفة' : 'إضافة وظيفة';
  $('jobId').value = job?.id || '';
  $('jobCompany').value = job?.company || '';
  $('jobTitle').value = job?.title || '';
  $('jobCity').value = job?.city || '';
  $('jobUrl').value = job?.url || '';
  $('jobSource').value = job?.source || '';
  $('jobPostedDate').value = job?.postedDate || '';
  $('jobAppliedDate').value = job?.appliedDate || '';
  $('jobAdvertisedSalary').value = job?.advertisedSalary || '';
  $('jobExpectedSalary').value = job?.expectedSalary || '';
  fillStatusOptions($('jobStatus'), job?.status);
  $('jobRequirements').value = job?.requirements || '';
  $('jobNote').value = job?.note || '';
  $('deleteJobBtn').hidden = !job;
  $('jobDialog').showModal();
}
function openDetails(job) {
  const days = C.daysSince(job.appliedDate);
  $('detailContent').innerHTML = `
    <h2>${esc(job.title)}</h2>
    <div class="meta">
      الشركة: ${esc(job.company)}<br>المدينة: ${esc(job.city || '—')}<br>
      المصدر: ${esc(C.normalizeSource(job.source))}<br>الحالة: ${esc(statusLabel(job))}<br>
      تاريخ الإعلان: ${esc(job.postedDate || '—')}<br>
      الراتب المعلن: ${esc(job.advertisedSalary || '—')}<br>
      الراتب المتوقع: ${esc(job.expectedSalary || '—')}<br>
      تاريخ التقديم: ${esc(job.appliedDate || '—')}${days !== null ? ' · منذ ' + days + ' يوم' : ''}<br>
      المعرف: <span dir="ltr">${esc(job.id)}</span>
    </div>
    ${job.requirements ? `<div><strong>المتطلبات</strong><p>${esc(job.requirements)}</p></div>` : ''}
    <label>ملاحظتي على هذه الوظيفة<textarea id="detailNote" rows="3">${esc(job.note || '')}</textarea></label>
    <label>حالة ما بعد التقديم
      <select id="detailPostStatus">
        <option value="">— لا تغيير —</option>
        <option value="applied_waiting">بانتظار رد</option>
        <option value="viewed">تمت مشاهدة الطلب</option>
        <option value="interview">مقابلة</option>
        <option value="declined">اعتذار</option>
        <option value="offer">عرض وظيفي</option>
      </select>
    </label>
    <div class="row" style="flex-wrap:wrap">
      ${job.url ? `<a class="btn primary grow" href="${esc(job.url)}" target="_blank" rel="noopener">فتح الإعلان</a>` : ''}
      <button class="btn outline grow" id="detailEdit">تعديل</button>
      <button class="btn primary grow" id="detailSave">حفظ الملاحظة والحالة</button>
      <button class="btn outline grow" id="detailClose">إغلاق</button>
    </div>`;
  $('detailDialog').showModal();
  $('detailClose').onclick = () => $('detailDialog').close();
  $('detailEdit').onclick = () => { $('detailDialog').close(); openJobForm(job); };
  $('detailSave').onclick = () => {
    job.note = $('detailNote').value;
    const post = $('detailPostStatus').value;
    if (post) {
      job.status = post;
      if (!job.appliedDate) job.appliedDate = new Date().toISOString().slice(0,10);
    }
    job.updatedAt = new Date().toISOString();
    save(); render(); $('detailDialog').close(); toast('حُفظت الملاحظة والحالة.');
  };
}

/* ---------- Email form ---------- */
function openEmailForm(email) {
  $('emailFormTitle').textContent = email ? 'تعديل سجل إيميل' : 'إضافة سجل إيميل';
  $('emailId').value = email?.id || '';
  $('emailCompany').value = email?.company || '';
  $('emailSubject').value = email?.subject || '';
  $('emailDate').value = email?.date || new Date().toISOString().slice(0,10);
  $('emailType').value = email?.type || 'تقديم';
  $('emailStatus').value = email?.status || 'بانتظار رد';
  $('emailUrl').value = email?.url || '';
  $('emailNote').value = email?.note || '';
  $('deleteEmailBtn').hidden = !email;
  $('emailDialog').showModal();
}

/* ---------- Sharing / backup ---------- */
async function shareText(title, text, filename) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return 'shared'; }
    catch (err) { if (err && err.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(text); toast('نُسخ النص؛ الصقه حيث تريد.'); return 'copied'; }
  catch (_) {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    downloadBlob(blob, filename || 'job-board.txt');
    return 'downloaded';
  }
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- Reminder ---------- */
async function showNotification(title, body) {
  if (!('Notification' in window)) throw new Error('الإشعارات غير مدعومة في هذا المتصفح.');
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('لم يُمنح إذن الإشعارات.');
  const options = { body, icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar',
    data: { url: './#approvals' } };
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(title, options);
  } else {
    new Notification(title, options);
  }
}
function checkReminderOnOpen() {
  if (!state.settings.reminderEnabled) return;
  const pending = state.jobs.filter(C.isPending).length;
  if (!pending) return;
  const now = new Date();
  const [h, m] = String(state.settings.reminderTime || '18:00').split(':').map(Number);
  const dueTime = new Date(now); dueTime.setHours(h || 18, m || 0, 0, 0);
  const today = now.toISOString().slice(0,10);
  if (now >= dueTime && state.settings.lastReminderDate !== today) {
    const banner = $('reminderBanner');
    banner.hidden = false;
    banner.innerHTML = `عندك <strong>${pending}</strong> وظيفة بانتظار اعتمادك. <button class="btn outline" id="bannerApprovals" type="button">فتح الموافقات</button>`;
    $('bannerApprovals').onclick = () => showView('approvals');
    state.settings.lastReminderDate = today; save();
    if ('Notification' in window && Notification.permission === 'granted') {
      showNotification('لوحة متابعة الوظائف', `عندك ${pending} وظيفة بانتظار اعتمادك.`).catch(()=>{});
    }
  }
}

/* ---------- Events ---------- */
document.querySelectorAll('.bottom-nav button').forEach((btn) => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});
$('settingsBtn').onclick = () => showView('settings');
$('backBtn').onclick = () => showView(lastView || 'home');
$('themeToggle').onclick = () => {
  const order = ['system','light','dark'];
  state.settings.theme = order[(order.indexOf(state.settings.theme || 'system') + 1) % order.length];
  save(); applyTheme(); toast('المظهر: ' + ({system:'حسب النظام',light:'نهاري',dark:'ليلي'}[state.settings.theme]));
};
$('themeSelect').onchange = (e) => { state.settings.theme = e.target.value; save(); applyTheme(); };
$('saveGeneralNotes').onclick = () => { state.generalNotes = $('generalNotes').value; save(); toast('حُفظت الملاحظات العامة.'); };
$('followUpAlert').onclick = () => { showFollowUps = !showFollowUps; renderHome(); };
['jobSearch','cityFilter','statusFilter'].forEach((id) => $(id).addEventListener('input', renderJobs));
$('addJobBtn').onclick = () => openJobForm(null);
$('addEmailBtn').onclick = () => openEmailForm(null);

document.body.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'details') { const job = jobById(id); if (job) openDetails(job); }
  if (btn.dataset.action === 'approve' || btn.dataset.action === 'reject') {
    const job = jobById(id); if (!job) return;
    C.decide(job, btn.dataset.action === 'approve' ? 'approved' : 'rejected');
    save(); render(); toast(btn.dataset.action === 'approve' ? 'اعتُمدت الوظيفة.' : 'رُفضت الوظيفة.');
  }
  if (btn.dataset.action === 'undo') {
    const job = jobById(id); if (!job) return;
    C.undoDecision(job); save(); render(); toast('رجعت الوظيفة إلى بانتظار الاعتماد.');
  }
  if (btn.dataset.action === 'edit-email') {
    const email = state.emails.find((e) => e.id === id); if (email) openEmailForm(email);
  }
});

function decideAll(decision) {
  const pending = state.jobs.filter(C.isPending);
  if (!pending.length) return;
  const verb = decision === 'approved' ? 'اعتماد' : 'رفض';
  if (!confirm(`هل تريد ${verb} كل الوظائف المنتظرة؟ العدد: ${pending.length}`)) return;
  pending.forEach((job) => C.decide(job, decision));
  save(); render(); toast(`تم ${verb} ${pending.length} وظيفة. يمكنك التراجع من «قرارات سابقة».`);
}
$('approveAllBtn').onclick = () => decideAll('approved');
$('rejectAllBtn').onclick = () => decideAll('rejected');
$('shareDecisionsBtn').onclick = () => shareText('قراراتي', C.decisionsText(state.jobs), 'decisions.txt');

$('jobForm').addEventListener('submit', (event) => {
  if (event.submitter && event.submitter.value === 'cancel') return;
  event.preventDefault();
  const id = $('jobId').value;
  const existing = id ? jobById(id) : null;
  const status = $('jobStatus').value;
  const job = C.cleanJob({
    id: id || undefined, company: $('jobCompany').value, title: $('jobTitle').value,
    city: $('jobCity').value, url: $('jobUrl').value, source: $('jobSource').value,
    postedDate: $('jobPostedDate').value, appliedDate: $('jobAppliedDate').value,
    advertisedSalary: $('jobAdvertisedSalary').value, expectedSalary: $('jobExpectedSalary').value,
    status, requirements: $('jobRequirements').value, note: $('jobNote').value,
    decision: status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected'
      : status === 'pending_approval' ? 'pending' : existing?.decision || ''
  }, existing);
  if (!job.company || !job.title) { toast('الشركة والمسمى مطلوبان.'); return; }
  if (existing) state.jobs[state.jobs.indexOf(existing)] = job; else state.jobs.push(job);
  save(); render(); $('jobDialog').close(); toast('حُفظت الوظيفة.');
});
$('deleteJobBtn').onclick = () => {
  const id = $('jobId').value;
  if (!confirm('حذف هذه الوظيفة نهائيًا من اللوحة؟')) return;
  state.jobs = state.jobs.filter((j) => j.id !== id);
  save(); render(); $('jobDialog').close(); toast('حُذفت الوظيفة.');
};

$('emailForm').addEventListener('submit', (event) => {
  if (event.submitter && event.submitter.value === 'cancel') return;
  event.preventDefault();
  const id = $('emailId').value;
  const existing = id ? state.emails.find((e) => e.id === id) : null;
  const email = C.cleanEmail({
    id: id || undefined, company: $('emailCompany').value, subject: $('emailSubject').value,
    date: $('emailDate').value, type: $('emailType').value, status: $('emailStatus').value,
    url: $('emailUrl').value, note: $('emailNote').value, manual: true
  }, existing);
  if (existing) state.emails[state.emails.indexOf(existing)] = email; else state.emails.push(email);
  save(); render(); $('emailDialog').close(); toast('حُفظ سجل الإيميل.');
});
$('deleteEmailBtn').onclick = () => {
  const id = $('emailId').value;
  if (!confirm('حذف سجل الإيميل هذا؟')) return;
  state.emails = state.emails.filter((e) => e.id !== id);
  save(); render(); $('emailDialog').close(); toast('حُذف السجل.');
};

$('reminderEnabled').onchange = (e) => { state.settings.reminderEnabled = e.target.checked; save(); };
$('reminderTime').onchange = (e) => { state.settings.reminderTime = e.target.value || '18:00'; save(); };
$('testNotificationBtn').onclick = async () => {
  try {
    const pending = state.jobs.filter(C.isPending).length;
    await showNotification('لوحة متابعة الوظائف', pending
      ? `إشعار تجريبي: عندك ${pending} وظيفة بانتظار اعتمادك.`
      : 'إشعار تجريبي: لا وظائف بانتظار الاعتماد الآن.');
    toast('أُرسل الإشعار التجريبي.');
  } catch (err) { toast(err.message || 'تعذر إرسال الإشعار التجريبي.'); }
};

function parsePastedJson(text) {
  try { return JSON.parse(text); }
  catch (_) {
    // Copying long JSON from chat can insert line breaks inside strings.
    return JSON.parse(String(text).replace(/[\r\n]+/g, ' '));
  }
}
function importPayload(payload) {
  const result = C.mergeImport(state, payload);
  state = result.state; save(); render();
  toast(`تم الاستيراد: أُضيفت ${result.jobsAdded} وظيفة وحُدّثت ${result.jobsUpdated}، وأُضيف ${result.emailsAdded} إيميل وحُدّث ${result.emailsUpdated}.`);
}
$('importBtn').onclick = () => {
  try {
    const payload = parsePastedJson($('importText').value);
    importPayload(payload);
    $('importText').value = '';
  } catch (err) {
    toast('خطأ في الاستيراد: ' + (err.message || 'JSON غير صالح.'));
  }
};
$('importFile').onchange = async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try { importPayload(parsePastedJson(await file.text())); }
  catch (err) { toast('خطأ في الاستيراد: ' + (err.message || 'JSON غير صالح.')); }
  event.target.value = '';
};
$('backupBtn').onclick = async () => {
  const text = JSON.stringify(C.makeBackup(state), null, 2);
  const filename = 'job-board-backup-' + new Date().toISOString().slice(0,10) + '.json';
  if (navigator.share && navigator.canShare) {
    const file = new File([text], filename, { type: 'application/json' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ title: 'نسخة احتياطية', files: [file] }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; }
    }
  }
  downloadBlob(new Blob([text], { type: 'application/json' }), filename);
  toast('نُزّلت النسخة الاحتياطية.');
};
$('restoreBtn').onclick = () => {
  try {
    const payload = parsePastedJson($('restoreText').value);
    if (!confirm('الاسترجاع يستبدل بيانات اللوحة الحالية بالنسخة الملصقة. متابعة؟')) return;
    state = C.restoreBackup(payload, state);
    save(); render(); toast('استُرجعت النسخة الاحتياطية.');
    $('restoreText').value = '';
  } catch (err) { toast('خطأ في الاسترجاع: ' + (err.message || 'JSON غير صالح.')); }
};

/* ---------- Init ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
applyTheme();
showView(location.hash === '#approvals' ? 'approvals' : 'home');
checkReminderOnOpen();
