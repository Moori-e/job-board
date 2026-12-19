/* Pure logic for لوحة متابعة الوظائف — usable in browser and Node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JobBoardCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const APPLIED_STATUSES = ['applied_waiting', 'viewed', 'interview', 'declined', 'offer'];
  const STATUS_LABELS = {
    discovered: 'مكتشفة',
    pending_approval: 'بانتظار الاعتماد',
    approved: 'معتمدة',
    rejected: 'مرفوضة',
    applied_waiting: 'بانتظار رد',
    viewed: 'تمت مشاهدة الطلب',
    interview: 'مقابلة',
    declined: 'اعتذار',
    offer: 'عرض وظيفي'
  };

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function normalizeSource(source) {
    const raw = String(source || '').trim();
    if (!raw) return 'غير محدد';
    const key = raw.toLowerCase().replace(/[\s._\-/]+/g, '');
    const map = {
      linkedin: 'LinkedIn', linkedln: 'LinkedIn', لينكدإن: 'LinkedIn', لينكدان: 'LinkedIn',
      indeed: 'Indeed', إنديد: 'Indeed', انديد: 'Indeed',
      forasna: 'فرصنا', فرصنا: 'فرصنا', hrsd: 'فرصنا',
      gulftalent: 'GulfTalent', جلف: 'GulfTalent',
      workable: 'Workable', ووركابل: 'Workable',
      bayt: 'Bayt', بيتكوم: 'Bayt',
      jadarat: 'جدارات', جدارات: 'جدارات',
      company: 'موقع الشركة', companysite: 'موقع الشركة', companywebsite: 'موقع الشركة',
      website: 'موقع الشركة', موقع: 'موقع الشركة', موقعالشركة: 'موقع الشركة',
      email: 'إيميل', mail: 'إيميل', إيميل: 'إيميل', ايميل: 'إيميل', بريد: 'إيميل',
      telegram: 'Telegram', تيليجرام: 'Telegram', تلغرام: 'Telegram'
    };
    if (map[key]) return map[key];
    if (key.includes('linkedin')) return 'LinkedIn';
    if (key.includes('forasna') || raw.includes('فرصنا')) return 'فرصنا';
    if (key.includes('gulftalent')) return 'GulfTalent';
    if (key.includes('workable')) return 'Workable';
    if (key.includes('indeed')) return 'Indeed';
    return raw;
  }

  function isApplied(job) {
    return Boolean(job && (job.appliedDate || APPLIED_STATUSES.includes(job.status)));
  }
  function isPending(job) {
    return Boolean(job && (job.status === 'pending_approval' || job.decision === 'pending'));
  }

  function daysSince(dateStr, now) {
    if (!dateStr) return null;
    const then = new Date(dateStr + (String(dateStr).length === 10 ? 'T00:00:00' : ''));
    if (Number.isNaN(then.getTime())) return null;
    const current = now ? new Date(now) : new Date();
    const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.floor((startOf(current) - startOf(then)) / 86400000);
  }

  function followUpDue(jobs, now) {
    return (jobs || []).filter((job) => {
      if (!isApplied(job) || job.status !== 'applied_waiting') return false;
      const days = daysSince(job.appliedDate, now);
      return days !== null && days >= 7;
    });
  }

  function dashboardCounts(jobs) {
    const list = jobs || [];
    return {
      discovered: list.length,
      awaiting: list.filter(isPending).length,
      applied: list.filter(isApplied).length,
      interviews: list.filter((j) => j.status === 'interview').length
    };
  }

  function sourceStats(jobs) {
    const bySource = new Map();
    (jobs || []).forEach((job) => {
      const source = normalizeSource(job.source);
      if (!bySource.has(source)) bySource.set(source, { source, discovered: 0, applied: 0, interviews: 0, responses: 0 });
      const row = bySource.get(source);
      row.discovered += 1;
      if (isApplied(job)) row.applied += 1;
      if (job.status === 'interview' || job.status === 'offer') row.interviews += 1;
      if (['viewed', 'interview', 'declined', 'offer'].includes(job.status)) row.responses += 1;
    });
    const rows = Array.from(bySource.values()).map((row) => ({
      ...row,
      applicationRate: row.discovered ? Math.round((row.applied / row.discovered) * 100) : 0
    }));
    rows.sort((a, b) => b.applied - a.applied || b.discovered - a.discovered || a.source.localeCompare(b.source, 'ar'));
    return rows;
  }

  function distribution(jobs, field) {
    const map = new Map();
    (jobs || []).forEach((job) => {
      const value = field === 'status'
        ? (STATUS_LABELS[job.status] || job.status || 'غير محدد')
        : (String(job[field] || '').trim() || 'غير محدد');
      map.set(value, (map.get(value) || 0) + 1);
    });
    return Array.from(map.entries()).map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ar'));
  }

  function cleanJob(input, existing) {
    const now = new Date().toISOString();
    const base = existing || {};
    const job = {
      id: String(input.id || base.id || uid('job')),
      company: String(input.company ?? base.company ?? '').trim(),
      title: String(input.title ?? base.title ?? '').trim(),
      city: String(input.city ?? base.city ?? '').trim(),
      url: String(input.url ?? input.adUrl ?? base.url ?? '').trim(),
      source: String(input.source ?? base.source ?? '').trim(),
      postedDate: String(input.postedDate ?? base.postedDate ?? '').trim(),
      advertisedSalary: String(input.advertisedSalary ?? base.advertisedSalary ?? '').trim(),
      expectedSalary: String(input.expectedSalary ?? base.expectedSalary ?? '').trim(),
      status: String(input.status ?? base.status ?? 'pending_approval'),
      requirements: String(input.requirements ?? base.requirements ?? '').trim(),
      note: String(input.note ?? base.note ?? ''),
      appliedDate: String(input.appliedDate ?? base.appliedDate ?? '').trim(),
      decision: String(input.decision ?? base.decision ?? (input.status === 'pending_approval' || !input.status ? 'pending' : '')),
      createdAt: base.createdAt || input.createdAt || now,
      updatedAt: now
    };
    if (!STATUS_LABELS[job.status]) job.status = 'pending_approval';
    if (job.status === 'pending_approval' && !job.decision) job.decision = 'pending';
    if (job.status === 'approved') job.decision = 'approved';
    if (job.status === 'rejected') job.decision = 'rejected';
    return job;
  }

  function cleanEmail(input, existing) {
    const now = new Date().toISOString();
    const base = existing || {};
    return {
      id: String(input.id || base.id || uid('email')),
      company: String(input.company ?? base.company ?? '').trim(),
      subject: String(input.subject ?? base.subject ?? '').trim(),
      date: String(input.date ?? base.date ?? '').trim(),
      type: String(input.type ?? base.type ?? 'تقديم'),
      status: String(input.status ?? base.status ?? 'بانتظار رد'),
      note: String(input.note ?? base.note ?? ''),
      url: String(input.url ?? input.emailUrl ?? base.url ?? '').trim(),
      jobId: String(input.jobId ?? base.jobId ?? ''),
      manual: Boolean(base.manual || input.manual),
      createdAt: base.createdAt || input.createdAt || now,
      updatedAt: now
    };
  }

  function validateImport(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('الصيغة غير صحيحة: يجب أن يكون JSON كائنًا يحتوي jobs و/أو emails.');
    }
    const jobs = payload.jobs === undefined ? [] : payload.jobs;
    const emails = payload.emails === undefined ? [] : payload.emails;
    if (!Array.isArray(jobs) || !Array.isArray(emails)) {
      throw new Error('الصيغة غير صحيحة: jobs وemails يجب أن يكونا قائمتين.');
    }
    if (!jobs.length && !emails.length) throw new Error('لا توجد وظائف أو إيميلات في الملف.');
    jobs.forEach((job, i) => {
      if (!job || typeof job !== 'object' || !String(job.company || '').trim() || !String(job.title || '').trim()) {
        throw new Error('الوظيفة رقم ' + (i + 1) + ' ينقصها company أو title.');
      }
    });
    emails.forEach((email, i) => {
      if (!email || typeof email !== 'object' || (!String(email.company || '').trim() && !String(email.subject || '').trim())) {
        throw new Error('الإيميل رقم ' + (i + 1) + ' ينقصه company أو subject.');
      }
    });
    return { jobs, emails };
  }

  /**
   * Merge imported updates without deleting local decisions, notes,
   * post-application progress, or manual records.
   */
  function mergeImport(state, payload) {
    const { jobs: incomingJobs, emails: incomingEmails } = validateImport(payload);
    const next = JSON.parse(JSON.stringify(state));
    next.jobs = next.jobs || [];
    next.emails = next.emails || [];
    let jobsAdded = 0, jobsUpdated = 0, emailsAdded = 0, emailsUpdated = 0;

    incomingJobs.forEach((incoming) => {
      const idx = incoming.id ? next.jobs.findIndex((j) => j.id === String(incoming.id)) : -1;
      if (idx === -1) {
        const job = cleanJob(incoming);
        if (!job.status) job.status = 'pending_approval';
        next.jobs.push(job);
        jobsAdded += 1;
      } else {
        const existing = next.jobs[idx];
        const mergedInput = { ...incoming };
        // Preserve the user's own decision/note/progress over imported values.
        if (existing.note) mergedInput.note = existing.note;
        if (existing.decision && existing.decision !== 'pending') {
          mergedInput.decision = existing.decision;
          if (!isApplied(existing)) mergedInput.status = existing.status;
        }
        if (isApplied(existing)) {
          mergedInput.status = existing.status;
          mergedInput.appliedDate = existing.appliedDate;
        }
        next.jobs[idx] = cleanJob(mergedInput, existing);
        jobsUpdated += 1;
      }
    });

    incomingEmails.forEach((incoming) => {
      const idx = incoming.id ? next.emails.findIndex((e) => e.id === String(incoming.id)) : -1;
      if (idx === -1) {
        next.emails.push(cleanEmail(incoming));
        emailsAdded += 1;
      } else {
        const existing = next.emails[idx];
        const mergedInput = { ...incoming };
        if (existing.note) mergedInput.note = existing.note;
        if (existing.manual) mergedInput.manual = true;
        next.emails[idx] = cleanEmail(mergedInput, existing);
        emailsUpdated += 1;
      }
    });

    return { state: next, jobsAdded, jobsUpdated, emailsAdded, emailsUpdated };
  }

  function decide(job, decision) {
    const previous = { status: job.status, decision: job.decision };
    job.decision = decision;
    job.status = decision === 'approved' ? 'approved' : 'rejected';
    job.updatedAt = new Date().toISOString();
    return previous;
  }

  function undoDecision(job) {
    job.decision = 'pending';
    job.status = 'pending_approval';
    job.updatedAt = new Date().toISOString();
    return job;
  }

  function decisionsText(jobs) {
    const approved = (jobs || []).filter((j) => j.decision === 'approved');
    const rejected = (jobs || []).filter((j) => j.decision === 'rejected');
    const line = (j) => '- [' + j.id + '] ' + j.company + ' — ' + j.title + (j.city ? ' — ' + j.city : '') +
      (j.note ? '\n  ملاحظتي: ' + j.note : '');
    return [
      'قراراتي في لوحة متابعة الوظائف',
      '',
      'المعتمدة (' + approved.length + '):',
      approved.length ? approved.map(line).join('\n') : '- لا شيء',
      '',
      'المرفوضة (' + rejected.length + '):',
      rejected.length ? rejected.map(line).join('\n') : '- لا شيء'
    ].join('\n');
  }

  function makeBackup(state) {
    return {
      app: 'job-board-pwa',
      version: 1,
      exportedAt: new Date().toISOString(),
      jobs: state.jobs || [],
      emails: state.emails || [],
      generalNotes: state.generalNotes || '',
      settings: state.settings || {}
    };
  }

  function restoreBackup(payload, currentState) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('ملف النسخة الاحتياطية غير صالح.');
    }
    if (payload.jobs !== undefined && !Array.isArray(payload.jobs)) throw new Error('قائمة jobs في النسخة غير صالحة.');
    if (payload.emails !== undefined && !Array.isArray(payload.emails)) throw new Error('قائمة emails في النسخة غير صالحة.');
    const next = JSON.parse(JSON.stringify(currentState || {}));
    next.jobs = (payload.jobs || []).map((j) => cleanJob(j, j));
    next.emails = (payload.emails || []).map((e) => cleanEmail(e, e));
    next.generalNotes = String(payload.generalNotes || '');
    next.settings = { ...(next.settings || {}), ...(payload.settings || {}) };
    return next;
  }

  return {
    APPLIED_STATUSES, STATUS_LABELS, uid, normalizeSource, isApplied, isPending,
    daysSince, followUpDue, dashboardCounts, sourceStats, distribution,
    cleanJob, cleanEmail, validateImport, mergeImport, decide, undoDecision,
    decisionsText, makeBackup, restoreBackup
  };
});
