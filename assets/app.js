const STORAGE_KEY = 'thbao84_qlvb_kpi_edits_v2';
const CUSTOM_TASKS_KEY = 'thbao84_qlvb_custom_tasks_v1';
const DAILY_NOTES_KEY = 'thbao84_qlvb_daily_notes_v1';

const VIEW_TITLES = {
  today: 'Tổng quan công việc hôm nay',
  tasks: 'Danh sách văn bản & Nhiệm vụ',
  kpi: 'Báo cáo & Giờ chuẩn KPI',
  catalog: 'Danh mục 13 Mã KPI (Biểu 3)'
};

const state = {
  baseTasks: [],
  catalog: [],
  catalogMap: {},
  updatedAt: '--',
  currentView: 'today',
  priorityTab: 'upcoming',
  viewMode: 'table',
  activeDocId: null,
  recentOnly: false
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function getTodayStr() {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
}

function formatVietnameseToday() {
  const days = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const now = new Date();
  const wd = days[now.getDay()];
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${wd}, ngày ${d}/${m}/${now.getFullYear()} · Theo dõi điều hành hàng ngày`;
}

function parseVnDate(str) {
  const m = String(str || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (Number.isNaN(dt.getTime())) return null;
  dt.setHours(0, 0, 0, 0);
  return dt;
}

function getDeadlineInfo(task) {
  const dueDate = parseVnDate(task.hanXuLy);
  if (task.trangThai === 'Đã hoàn thành') {
    return {
      category: 'done',
      daysLeft: null,
      label: task.ngayHoanThanh ? `Xong ${task.ngayHoanThanh}` : 'Đã hoàn thành',
      cls: 'due-safe',
      dueDate
    };
  }
  if (!dueDate) {
    return {
      category: 'none',
      daysLeft: null,
      label: 'Theo dõi thường xuyên',
      cls: 'due-none',
      dueDate: null
    };
  }
  const diffDays = Math.round((dueDate - getToday()) / 86400000);
  if (diffDays < 0) {
    return {
      category: 'overdue',
      daysLeft: diffDays,
      label: `Quá hạn ${Math.abs(diffDays)} ngày`,
      cls: 'due-overdue',
      dueDate
    };
  }
  if (diffDays === 0) {
    return {
      category: 'soon',
      daysLeft: 0,
      label: 'Hết hạn hôm nay',
      cls: 'due-soon',
      dueDate
    };
  }
  if (diffDays <= 7) {
    return {
      category: 'soon',
      daysLeft: diffDays,
      label: `Còn ${diffDays} ngày`,
      cls: 'due-soon',
      dueDate
    };
  }
  return {
    category: 'safe',
    daysLeft: diffDays,
    label: `Còn ${diffDays} ngày`,
    cls: 'due-safe',
    dueDate
  };
}

function urgencyRank(t) {
  if (t.trangThai === 'Đã hoàn thành') return 90000;
  const d = t.dueInfo;
  if (d.category === 'soon') return 100 + (d.daysLeft ?? 0);
  if (d.category === 'overdue') {
    const past = Math.abs(d.daysLeft ?? 0);
    // Vừa quá hạn 1-7 ngày cần rà soát gấp hơn quá hạn cũ
    return past <= 7 ? 200 + past : 400 + past;
  }
  if (t.trangThai === 'Đang xử lý') return 350;
  if (d.category === 'safe') return 1000 + (d.daysLeft ?? 0);
  return 5000;
}

function loadJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function loadEdits() {
  return loadJsonStorage(STORAGE_KEY, {});
}

function loadCustomTasks() {
  const arr = loadJsonStorage(CUSTOM_TASKS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

function saveEdit(docId, field, value, silent = false) {
  const edits = loadEdits();
  edits[docId] = edits[docId] || {};
  edits[docId][field] = value;
  if (field === 'trangThai') {
    if (value === 'Đã hoàn thành' && !edits[docId].ngayHoanThanh) {
      edits[docId].ngayHoanThanh = getTodayStr();
    } else if (value !== 'Đã hoàn thành') {
      edits[docId].ngayHoanThanh = '';
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(edits));
  renderAll();
  if (state.activeDocId === docId) {
    renderDrawer(docId);
  }
  if (!silent) {
    showToast('Đã lưu thay đổi');
  }
}

function getMergedTasks() {
  const edits = loadEdits();
  const custom = loadCustomTasks();
  const combined = [...custom, ...state.baseTasks];
  return combined.map((t) => {
    const e = edits[t.docId] || {};
    const merged = {
      ...t,
      phanCong: e.phanCong !== undefined ? e.phanCong : t.phanCong,
      hanXuLy: e.hanXuLy !== undefined ? e.hanXuLy : t.hanXuLy,
      trangThai: e.trangThai !== undefined ? e.trangThai : t.trangThai,
      ketQua: e.ketQua !== undefined ? e.ketQua : (t.ketQua || ''),
      ngayHoanThanh: e.ngayHoanThanh !== undefined ? e.ngayHoanThanh : (t.ngayHoanThanh || '')
    };
    merged.dueInfo = getDeadlineInfo(merged);
    merged.arrivalDate = parseVnDate(merged.ngayDen) || parseVnDate(merged.ngayVB);
    return merged;
  });
}

function isRecentTask(t) {
  const dt = t.arrivalDate;
  if (!dt) return false;
  const cutoff = new Date(2026, 11, 18); // Từ 18/12/2026 trở lại đây
  cutoff.setHours(0, 0, 0, 0);
  return dt >= cutoff;
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

/* ==================== CHUYỂN VIEW & SIDEBAR ==================== */
function switchView(viewName) {
  state.currentView = viewName;
  document.querySelectorAll('.view-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  document.getElementById('pageTitle').textContent = VIEW_TITLES[viewName] || 'Bàn Điều Hành';
  closeMobileSidebar();
}

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebarBackdrop').classList.add('open');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarBackdrop').classList.remove('open');
}

/* ==================== RENDER SIDEBAR COUNTS ==================== */
function renderSidebarCounts(tasks) {
  const direct = tasks.filter((t) => t.phanCong === 'Giao trực tiếp');
  const doingDrafts = tasks.filter((t) => t.trangThai === 'Đang xử lý' || t.draftFilePath).length;
  const soon = direct.filter((t) => t.dueInfo.category === 'soon').length;
  const overdue = direct.filter((t) => t.dueInfo.category === 'overdue').length;
  const xlcOpen = tasks.filter((t) => t.vaiTro === 'XLC' && t.trangThai !== 'Đã hoàn thành').length;
  const recent = tasks.filter((t) => isRecentTask(t) && t.trangThai !== 'Đã hoàn thành').length;

  document.getElementById('navUrgentCount').textContent = soon + overdue;
  document.getElementById('navTaskCount').textContent = tasks.length;
  const doingEl = document.getElementById('quickDoingCount');
  if (doingEl) doingEl.textContent = doingDrafts;
  document.getElementById('quickSoonCount').textContent = soon;
  document.getElementById('quickOverdueCount').textContent = overdue;
  document.getElementById('quickXlcCount').textContent = xlcOpen;
  document.getElementById('quickRecentCount').textContent = recent;
}

/* ==================== VIEW 1: TỔNG QUAN HÔM NAY ==================== */
function renderTodayView(tasks) {
  const direct = tasks.filter((t) => t.phanCong === 'Giao trực tiếp');
  const directOpen = direct.filter((t) => t.trangThai !== 'Đã hoàn thành');
  const directDoing = direct.filter((t) => t.trangThai === 'Đang xử lý');
  const directDone = direct.filter((t) => t.trangThai === 'Đã hoàn thành');
  const soonList = directOpen.filter((t) => t.dueInfo.category === 'soon');
  const overdueList = directOpen.filter((t) => t.dueInfo.category === 'overdue');

  const now = new Date();
  const curMonthKey = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  const monthTasks = direct.filter((t) => {
    const dt = parseVnDate(t.ngayHoanThanh) || t.arrivalDate;
    return dt && `${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}` === curMonthKey;
  });
  const monthDone = monthTasks.filter((t) => t.trangThai === 'Đã hoàn thành');
  const monthHoursDone = monthDone.reduce((s, t) => s + (Number(t.gioChuan) || 0), 0);
  const allDoneHours = tasks
    .filter((t) => t.trangThai === 'Đã hoàn thành')
    .reduce((s, t) => s + (Number(t.gioChuan) || 0), 0);

  document.getElementById('todayStats').innerHTML = `
    <div class="kpi-tile clickable" data-jump="soon">
      <div class="kpi-tile-label">Sắp hết hạn (≤ 7 ngày)</div>
      <div class="kpi-tile-num tone-warn">${soonList.length}</div>
      <div class="kpi-tile-foot">Việc giao trực tiếp cần chốt ngay tuần này</div>
    </div>
    <div class="kpi-tile clickable" data-jump="overdue">
      <div class="kpi-tile-label">Quá hạn cần rà soát</div>
      <div class="kpi-tile-num tone-danger">${overdueList.length}</div>
      <div class="kpi-tile-foot">Kiểm tra tiến độ gửi báo cáo hoặc đóng việc</div>
    </div>
    <div class="kpi-tile clickable" data-jump="direct-open">
      <div class="kpi-tile-label">Giao trực tiếp chưa xong</div>
      <div class="kpi-tile-num tone-accent">${directOpen.length}</div>
      <div class="kpi-tile-foot">Trong đó ${directDoing.length} đang xử lý · ${tasks.filter((t) => t.vaiTro === 'XLC' && t.trangThai !== 'Đã hoàn thành').length} XLC</div>
    </div>
    <div class="kpi-tile clickable" data-jump="kpi">
      <div class="kpi-tile-label">Đã hoàn thành &amp; Giờ chuẩn</div>
      <div class="kpi-tile-num tone-done">${tasks.filter((t) => t.trangThai === 'Đã hoàn thành').length} <span style="font-size:15px;font-weight:600;color:var(--ink-muted)">/ ${tasks.length}</span></div>
      <div class="kpi-tile-foot">Tích lũy <strong>${allDoneHours.toFixed(1)}h</strong> (Tháng ${curMonthKey}: ${monthHoursDone.toFixed(1)}h)</div>
    </div>
  `;

  document.querySelectorAll('#todayStats .kpi-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      const target = tile.dataset.jump;
      if (target === 'kpi') {
        switchView('kpi');
      } else if (target === 'soon') {
        applyQuickFilter('soon');
      } else if (target === 'overdue') {
        applyQuickFilter('overdue');
      } else if (target === 'direct-open') {
        resetTaskFilters();
        document.getElementById('assignFilter').value = 'Giao trực tiếp';
        document.getElementById('statusFilter').value = 'Chưa xử lý';
        switchView('tasks');
        renderAll();
      }
    });
  });

  // Danh sách ưu tiên theo tab đang chọn
  let queue = [];
  if (state.priorityTab === 'upcoming') {
    queue = [...soonList].sort((a, b) => (a.dueInfo.daysLeft ?? 99) - (b.dueInfo.daysLeft ?? 99));
    // Bổ sung các việc vừa quá hạn <= 5 ngày ngay phía dưới nếu sắp hết hạn ít hơn 8
    const veryRecentOverdue = overdueList
      .filter((t) => Math.abs(t.dueInfo.daysLeft ?? 99) <= 5)
      .sort((a, b) => Math.abs(a.dueInfo.daysLeft) - Math.abs(b.dueInfo.daysLeft));
    queue = [...queue, ...veryRecentOverdue];
  } else if (state.priorityTab === 'overdue') {
    queue = [...overdueList].sort((a, b) => Math.abs(a.dueInfo.daysLeft) - Math.abs(b.dueInfo.daysLeft));
  } else if (state.priorityTab === 'doing') {
    queue = tasks.filter((t) => t.trangThai === 'Đang xử lý').sort((a, b) => urgencyRank(a) - urgencyRank(b));
  } else {
    queue = directOpen.filter((t) => isRecentTask(t)).sort((a, b) => (b.arrivalDate || 0) - (a.arrivalDate || 0));
  }

  const shown = queue.slice(0, 12);
  const listEl = document.getElementById('priorityList');
  if (shown.length === 0) {
    listEl.innerHTML = '<div class="empty-state">Không có đầu việc nào trong nhóm này.</div>';
  } else {
    listEl.innerHTML = shown
      .map((t) => {
        const isDone = t.trangThai === 'Đã hoàn thành';
        const roleCls = t.vaiTro === 'XLC' ? 'role-xlc' : 'role-ph';
        return `
        <div class="priority-item" data-doc-id="${esc(t.docId)}">
          <button class="check-toggle ${isDone ? 'done' : ''}" data-toggle-done="${esc(t.docId)}" title="${isDone ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu đã hoàn thành'}" aria-label="Đổi trạng thái hoàn thành">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 13l4 4L19 7"/></svg>
          </button>
          <div>
            <div class="priority-top">
              <span class="doc-code">${esc(t.soKyHieu || 'Chưa có số')}</span>
              <span class="role-chip ${roleCls}">${esc(t.vaiTro)}</span>
              <span class="kpi-chip">${esc(t.maKpi)}</span>
              <span class="doc-unit">${esc(t.donViBH)} · Đến ${esc(t.ngayDen)}</span>
            </div>
            <div class="priority-title">${esc(t.trichYeu)}</div>
            <p class="priority-task">${esc(t.nhiemVuCuThe || t.chiDaoLanhDao || '')}</p>
            ${t.draftFileUrl ? `<div style="margin-top:7px"><a class="draft-pill" href="${esc(t.draftFileUrl)}" data-draft-path="${esc(t.draftFilePath || '')}" target="_blank" data-stop-prop="1" title="Mở tệp dự thảo Word để chỉnh sửa">Mở dự thảo (.docx)</a></div>` : ''}
          </div>
          <div class="priority-right">
            <span class="due-tag ${t.dueInfo.cls}">${esc(t.dueInfo.label)}</span>
            <span class="muted-xs">${esc(t.hanXuLy || 'Chưa có hạn')}</span>
          </div>
        </div>`;
      })
      .join('');
  }

  document.getElementById('priorityFootnote').textContent =
    queue.length > shown.length
      ? `Đang hiển thị ${shown.length} / ${queue.length} đầu việc ưu tiên`
      : `Tổng cộng ${queue.length} đầu việc trong nhóm này`;

  // Vòng tròn tiến độ tháng
  const mTotal = monthTasks.length;
  const mDoneCount = monthDone.length;
  const pct = mTotal ? Math.round((mDoneCount / mTotal) * 100) : 0;
  document.getElementById('monthRatePill').textContent = `${pct}%`;

  const r = 36;
  const circ = 2 * Math.PI * r;
  const dash = circ * (pct / 100);
  document.getElementById('monthProgressBox').innerHTML = `
    <svg class="ring-svg" viewBox="0 0 92 92" aria-label="Tiến độ hoàn thành tháng ${curMonthKey}: ${pct}%">
      <circle cx="46" cy="46" r="${r}" fill="none" stroke="#eceae2" stroke-width="9"></circle>
      <circle cx="46" cy="46" r="${r}" fill="none" stroke="#0f5c4d" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 46 46)"></circle>
      <text x="46" y="50" text-anchor="middle" font-size="16" font-weight="700" fill="#18181b">${pct}%</text>
    </svg>
    <div class="ring-metrics">
      <div><span>Kỳ đánh giá</span><strong>Tháng ${curMonthKey}</strong></div>
      <div><span>Việc trực tiếp</span><strong>${mDoneCount} / ${mTotal} xong</strong></div>
      <div><span>Giờ chuẩn tháng</span><strong>${monthHoursDone.toFixed(2)}h</strong></div>
      <div><span>Tất cả trực tiếp</span><strong>${directDone.length} / ${direct.length} xong</strong></div>
    </div>
  `;

  // Mini bars theo Mã KPI (top 6 mã của việc giao trực tiếp)
  const kpiCounts = {};
  direct.forEach((t) => {
    const code = t.maKpi || 'KHÁC';
    if (!kpiCounts[code]) kpiCounts[code] = { total: 0, done: 0 };
    kpiCounts[code].total++;
    if (t.trangThai === 'Đã hoàn thành') kpiCounts[code].done++;
  });
  const topKpi = Object.entries(kpiCounts)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 6);
  const maxVal = Math.max(1, ...topKpi.map((x) => x[1].total));

  document.getElementById('todayKpiBars').innerHTML = topKpi
    .map(([code, g]) => {
      const pctBar = Math.round((g.total / maxVal) * 100);
      return `
      <div class="mini-bar-row">
        <div class="mini-bar-head">
          <span><strong>${esc(code)}</strong></span>
          <span class="muted-xs">${g.done}/${g.total} xong</span>
        </div>
        <div class="mini-bar-track">
          <div class="mini-bar-fill" style="width:${pctBar}%"></div>
        </div>
      </div>`;
    })
    .join('');
}

/* ==================== VIEW 2: DANH SÁCH VĂN BẢN & KANBAN ==================== */
function getFilteredTasks(tasks) {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const fa = document.getElementById('assignFilter').value;
  const fd = document.getElementById('deadlineFilter').value;
  const fr = document.getElementById('roleFilter').value;
  const fk = document.getElementById('kpiFilter').value;
  const fs = document.getElementById('statusFilter').value;
  const sortBy = document.getElementById('sortSelect').value;

  const filtered = tasks.filter((t) => {
    if (fa && t.phanCong !== fa) return false;
    if (fr && t.vaiTro !== fr) return false;
    if (fk && t.maKpi !== fk) return false;
    if (fs && t.trangThai !== fs) return false;
    if (state.recentOnly && !isRecentTask(t)) return false;
    if (fd) {
      const cat = t.dueInfo.category;
      if (fd === 'soon7' && cat !== 'soon') return false;
      if (fd === 'overdue' && cat !== 'overdue') return false;
      if (fd === 'urgent' && cat !== 'overdue' && cat !== 'soon') return false;
      if (fd === 'safe' && cat !== 'safe') return false;
    }
    if (q) {
      const hay = [
        t.soKyHieu, t.soDen, t.trichYeu, t.chiDaoLanhDao,
        t.nhiemVuCuThe, t.maKpi, t.donViBH, t.hanXuLy, t.ketQua
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === 'newest') {
      return (b.arrivalDate || 0) - (a.arrivalDate || 0);
    }
    if (sortBy === 'hours') {
      return (Number(b.gioChuan) || 0) - (Number(a.gioChuan) || 0);
    }
    return urgencyRank(a) - urgencyRank(b);
  });

  return filtered;
}

function statusClass(st) {
  if (st === 'Đã hoàn thành') return 'status-done';
  if (st === 'Đang xử lý') return 'status-doing';
  return 'status-todo';
}

function renderTasksView(tasks) {
  // Cập nhật dropdown mã KPI
  const kpiSel = document.getElementById('kpiFilter');
  const prevKpi = kpiSel.value;
  const codes = [...new Set(tasks.map((t) => t.maKpi).filter(Boolean))].sort();
  kpiSel.innerHTML =
    '<option value="">Tất cả Mã KPI</option>' +
    codes.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  kpiSel.value = prevKpi;

  const filtered = getFilteredTasks(tasks);
  const doneInFilter = filtered.filter((t) => t.trangThai === 'Đã hoàn thành').length;
  const hrsInFilter = filtered.reduce((s, t) => s + (Number(t.gioChuan) || 0), 0);
  const recentLabel = state.recentOnly ? ' · Đang lọc: Văn bản mới từ 18/12' : '';

  document.getElementById('resultCount').innerHTML =
    `Hiển thị <strong>${filtered.length}</strong> / ${tasks.length} văn bản · Hoàn thành: <strong>${doneInFilter}</strong> · Tổng định mức: <strong>${hrsInFilter.toFixed(1)}h</strong>${recentLabel}`;

  const tableBox = document.getElementById('tableContainer');
  const kanbanBox = document.getElementById('kanbanContainer');

  if (state.viewMode === 'table') {
    tableBox.hidden = false;
    kanbanBox.hidden = true;
    const tbody = document.getElementById('taskBody');
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state">Không tìm thấy văn bản phù hợp bộ lọc hiện tại.</div></td></tr>';
      return;
    }
    tbody.innerHTML = filtered
      .map((t) => {
        const roleCls = t.vaiTro === 'XLC' ? 'role-xlc' : 'role-ph';
        const rowCls = t.dueInfo.category === 'overdue' ? 'row-overdue' : '';
        const fileCnt = (t.files || []).length;
        return `
        <tr class="${rowCls}" data-row-doc="${esc(t.docId)}">
          <td>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
              <span class="doc-code">${esc(t.soKyHieu || 'Chưa có số')}</span>
              <span class="role-chip ${roleCls}">${esc(t.vaiTro)}</span>
            </div>
            <div class="muted-xs">${esc(t.donViBH)}</div>
            <div class="muted-xs">Đến: ${esc(t.ngayDen || '--')}${t.soDen ? ` · Số ${esc(t.soDen)}` : ''}</div>
            ${fileCnt ? `<div class="muted-xs" style="margin-top:3px">${fileCnt} tệp đính kèm</div>` : ''}
          </td>
          <td>
            <div class="cell-title">${esc(t.trichYeu)}</div>
            <div class="cell-task-desc">${esc(t.nhiemVuCuThe)}</div>
            ${t.draftFileUrl ? `<div style="margin-top:6px"><a class="draft-pill" href="${esc(t.draftFileUrl)}" data-draft-path="${esc(t.draftFilePath || '')}" target="_blank" data-stop-prop="1">Mở dự thảo: ${esc(t.draftFileName || 'Văn bản .docx')}</a></div>` : ''}
            ${t.chiDaoLanhDao ? `<div class="leader-note"><strong>Chỉ đạo:</strong> ${esc(t.chiDaoLanhDao)}</div>` : ''}
          </td>
          <td>
            <span class="kpi-chip">${esc(t.maKpi)}</span>
            <div class="muted-xs" style="margin-top:5px">${Number(t.gioChuan || 0).toFixed(2)} giờ</div>
            <div class="muted-xs">${esc(t.phanCong === 'Giao trực tiếp' ? 'Trực tiếp' : 'Chung phòng')}</div>
          </td>
          <td>
            <span class="due-tag ${t.dueInfo.cls}">${esc(t.dueInfo.label)}</span>
            <div class="muted-xs" style="margin-top:5px">${esc(t.hanXuLy || 'Chưa có mốc ngày')}</div>
          </td>
          <td>
            <select class="status-select ${statusClass(t.trangThai)}" data-inline-status="${esc(t.docId)}" aria-label="Trạng thái xử lý">
              <option value="Chưa xử lý" ${t.trangThai === 'Chưa xử lý' ? 'selected' : ''}>Chưa xử lý</option>
              <option value="Đang xử lý" ${t.trangThai === 'Đang xử lý' ? 'selected' : ''}>Đang xử lý</option>
              <option value="Đã hoàn thành" ${t.trangThai === 'Đã hoàn thành' ? 'selected' : ''}>Đã hoàn thành</option>
            </select>
            ${t.ngayHoanThanh ? `<div class="muted-xs" style="margin-top:4px">Xong: ${esc(t.ngayHoanThanh)}</div>` : ''}
          </td>
          <td>
            <button class="btn btn-outline btn-sm" data-open-drawer="${esc(t.docId)}">Mở</button>
          </td>
        </tr>`;
      })
      .join('');
  } else {
    tableBox.hidden = true;
    kanbanBox.hidden = false;
    const cols = [
      { key: 'Chưa xử lý', title: 'Chưa xử lý', dot: 'dot-amber' },
      { key: 'Đang xử lý', title: 'Đang xử lý', dot: 'dot-slate' },
      { key: 'Đã hoàn thành', title: 'Đã hoàn thành', dot: 'dot-emerald' }
    ];
    kanbanBox.innerHTML = cols
      .map((col) => {
        const items = filtered.filter((t) => t.trangThai === col.key);
        const cardsHtml = items.slice(0, 40).map((t) => {
          const roleCls = t.vaiTro === 'XLC' ? 'role-xlc' : 'role-ph';
          const nextStatus =
            col.key === 'Chưa xử lý'
              ? 'Đang xử lý'
              : col.key === 'Đang xử lý'
              ? 'Đã hoàn thành'
              : 'Chưa xử lý';
          const nextLabel =
            col.key === 'Chưa xử lý'
              ? 'Bắt đầu làm'
              : col.key === 'Đang xử lý'
              ? 'Hoàn thành'
              : 'Mở lại';
          return `
          <article class="kanban-card" data-open-drawer="${esc(t.docId)}">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="doc-code">${esc(t.soKyHieu || 'Chưa có số')}</span>
              <span class="role-chip ${roleCls}">${esc(t.vaiTro)}</span>
              <span class="kpi-chip">${esc(t.maKpi)}</span>
            </div>
            <div class="cell-title" style="font-size:13.5px;margin:0">${esc(t.trichYeu)}</div>
            <div class="muted-xs">${esc(t.donViBH)} · ${esc(t.ngayDen)}</div>
            ${t.draftFileUrl ? `<div><a class="draft-pill" href="${esc(t.draftFileUrl)}" data-draft-path="${esc(t.draftFilePath || '')}" target="_blank" data-stop-prop="1">Mở dự thảo (.docx)</a></div>` : ''}
            <div class="kanban-card-foot">
              <span class="due-tag ${t.dueInfo.cls}">${esc(t.dueInfo.label)}</span>
              <button class="btn btn-ghost btn-sm" data-move-doc="${esc(t.docId)}" data-move-to="${esc(nextStatus)}">${nextLabel}</button>
            </div>
          </article>`;
        }).join('');

        return `
        <div class="kanban-col">
          <div class="kanban-col-head">
            <span style="display:flex;align-items:center;gap:8px"><span class="dot ${col.dot}"></span>${col.title}</span>
            <span class="muted-xs">${items.length} việc</span>
          </div>
          ${cardsHtml || '<div class="empty-state" style="padding:22px 10px">Trống</div>'}
          ${items.length > 40 ? `<div class="muted-xs" style="text-align:center;padding:6px">Đang hiện 40/${items.length} việc (hãy dùng bộ lọc để thu hẹp)</div>` : ''}
        </div>`;
      })
      .join('');
  }
}

/* ==================== VIEW 3: BÁO CÁO KPI ==================== */
function getTaskPeriodDate(task) {
  return parseVnDate(task.ngayHoanThanh) || task.arrivalDate;
}

function matchPeriod(dt, type, val) {
  if (!dt) return false;
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const q = Math.ceil(m / 3);
  const dStr = `${String(dt.getDate()).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  if (type === 'day') return dStr === val;
  if (type === 'month') return `${String(m).padStart(2, '0')}/${y}` === val;
  if (type === 'quarter') return `Q${q}/${y}` === val;
  if (type === 'year') return String(y) === val;
  return true;
}

function populatePeriodOptions(tasks) {
  const type = document.getElementById('periodType').value;
  const valSel = document.getElementById('periodValue');
  const prev = valSel.value;
  let opts = [];

  if (type === 'day') {
    const today = getTodayStr();
    const dates = [...new Set(tasks.map((t) => t.ngayHoanThanh || t.ngayDen).filter(Boolean))];
    if (!dates.includes(today)) dates.unshift(today);
    opts = dates;
  } else if (type === 'month') {
    opts = [...new Set(tasks.map((t) => {
      const dt = getTaskPeriodDate(t);
      return dt ? `${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}` : null;
    }).filter(Boolean))].sort().reverse();
  } else if (type === 'quarter') {
    opts = [...new Set(tasks.map((t) => {
      const dt = getTaskPeriodDate(t);
      return dt ? `Q${Math.ceil((dt.getMonth() + 1) / 3)}/${dt.getFullYear()}` : null;
    }).filter(Boolean))].sort().reverse();
  } else {
    opts = [...new Set(tasks.map((t) => {
      const dt = getTaskPeriodDate(t);
      return dt ? String(dt.getFullYear()) : null;
    }).filter(Boolean))].sort().reverse();
  }

  valSel.innerHTML = opts.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
  if (opts.includes(prev)) valSel.value = prev;
}

function renderKpiView(tasks) {
  const scope = document.getElementById('reportScope').value;
  const scoped = scope === 'direct' ? tasks.filter((t) => t.phanCong === 'Giao trực tiếp') : tasks;

  const now = new Date();
  const curDay = getTodayStr();
  const curMonth = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  const curQuarter = `Q${Math.ceil((now.getMonth() + 1) / 3)}/${now.getFullYear()}`;
  const curYear = String(now.getFullYear());

  const calc = (type, val) => {
    const list = scoped.filter((t) => matchPeriod(getTaskPeriodDate(t), type, val));
    const done = list.filter((t) => t.trangThai === 'Đã hoàn thành');
    const hrs = done.reduce((s, t) => s + (Number(t.gioChuan) || 0), 0);
    const pct = list.length ? Math.round((done.length / list.length) * 100) : 0;
    return { total: list.length, done: done.length, hrs, pct };
  };

  const d = calc('day', curDay);
  const m = calc('month', curMonth);
  const q = calc('quarter', curQuarter);
  const y = calc('year', curYear);

  document.getElementById('periodCards').innerHTML = `
    <div class="period-card">
      <div class="period-card-label">Hôm nay (${curDay})</div>
      <div class="period-card-val">${d.done} / ${d.total} việc</div>
      <div class="period-card-sub">Đạt ${d.pct}% · ${d.hrs.toFixed(2)} giờ chuẩn</div>
    </div>
    <div class="period-card">
      <div class="period-card-label">Tháng ${curMonth}</div>
      <div class="period-card-val">${m.done} / ${m.total} việc</div>
      <div class="period-card-sub">Đạt ${m.pct}% · ${m.hrs.toFixed(2)} giờ chuẩn</div>
    </div>
    <div class="period-card">
      <div class="period-card-label">Quý ${curQuarter}</div>
      <div class="period-card-val">${q.done} / ${q.total} việc</div>
      <div class="period-card-sub">Đạt ${q.pct}% · ${q.hrs.toFixed(2)} giờ chuẩn</div>
    </div>
    <div class="period-card">
      <div class="period-card-label">Cả năm ${curYear}</div>
      <div class="period-card-val">${y.done} / ${y.total} việc</div>
      <div class="period-card-sub">Đạt ${y.pct}% · ${y.hrs.toFixed(2)} giờ chuẩn</div>
    </div>
  `;

  populatePeriodOptions(scoped);
  const pType = document.getElementById('periodType').value;
  const pVal = document.getElementById('periodValue').value;
  const periodTasks = scoped.filter((t) => matchPeriod(getTaskPeriodDate(t), pType, pVal));

  const groups = {};
  periodTasks.forEach((t) => {
    const code = t.maKpi || 'KHÁC';
    if (!groups[code]) {
      groups[code] = {
        name: t.tenKpi || state.catalogMap[code]?.ten_nhiem_vu || '',
        total: 0, done: 0, doing: 0, todo: 0, hoursDone: 0, hoursTotal: 0
      };
    }
    const g = groups[code];
    g.total++;
    g.hoursTotal += Number(t.gioChuan) || 0;
    if (t.trangThai === 'Đã hoàn thành') {
      g.done++;
      g.hoursDone += Number(t.gioChuan) || 0;
    } else if (t.trangThai === 'Đang xử lý') {
      g.doing++;
    } else {
      g.todo++;
    }
  });

  const rows = Object.entries(groups).sort((a, b) => b[1].total - a[1].total);
  let sumTotal = 0, sumDone = 0, sumDoing = 0, sumTodo = 0, sumHrsDone = 0, sumHrsTotal = 0;

  document.getElementById('kpiSummaryBody').innerHTML =
    rows.map(([code, g]) => {
      sumTotal += g.total;
      sumDone += g.done;
      sumDoing += g.doing;
      sumTodo += g.todo;
      sumHrsDone += g.hoursDone;
      sumHrsTotal += g.hoursTotal;
      const pct = g.total ? Math.round((g.done / g.total) * 100) : 0;
      return `
      <tr>
        <td><span class="kpi-chip">${esc(code)}</span></td>
        <td>${esc(g.name)}</td>
        <td class="num"><strong>${g.total}</strong></td>
        <td class="num" style="color:var(--done)"><strong>${g.done}</strong></td>
        <td class="num" style="color:var(--info)">${g.doing}</td>
        <td class="num" style="color:var(--warn)">${g.todo}</td>
        <td class="num"><strong>${pct}%</strong></td>
        <td class="num"><strong>${g.hoursDone.toFixed(2)}h</strong> <span class="muted-xs">/ ${g.hoursTotal.toFixed(1)}h</span></td>
      </tr>`;
    }).join('') || '<tr><td colspan="8"><div class="empty-state">Không có dữ liệu trong kỳ đã chọn.</div></td></tr>';

  const sumPct = sumTotal ? Math.round((sumDone / sumTotal) * 100) : 0;
  document.getElementById('kpiSummaryFoot').innerHTML = `
    <tr>
      <td colspan="2">Tổng cộng kỳ (${esc(pVal || '--')})</td>
      <td class="num">${sumTotal}</td>
      <td class="num" style="color:var(--done)">${sumDone}</td>
      <td class="num" style="color:var(--info)">${sumDoing}</td>
      <td class="num" style="color:var(--warn)">${sumTodo}</td>
      <td class="num">${sumPct}%</td>
      <td class="num">${sumHrsDone.toFixed(2)}h / ${sumHrsTotal.toFixed(1)}h</td>
    </tr>
  `;

  const maxCount = Math.max(1, ...rows.map((x) => x[1].total));
  document.getElementById('kpiBreakdown').innerHTML =
    rows.map(([code, g]) => {
      const wDone = (g.done / maxCount) * 100;
      const wDoing = (g.doing / maxCount) * 100;
      return `
      <div class="kpi-bar-item">
        <div class="kpi-bar-head">
          <span><strong>${esc(code)}</strong> — ${esc(g.name).slice(0, 84)}${g.name.length > 84 ? '...' : ''}</span>
          <span class="muted-xs">Hoàn thành: <strong>${g.done}/${g.total}</strong> (${g.hoursDone.toFixed(1)}h / ${g.hoursTotal.toFixed(1)}h)</span>
        </div>
        <div class="kpi-bar-track">
          <div class="kpi-bar-done" style="width:${wDone.toFixed(1)}%"></div>
          <div class="kpi-bar-doing" style="width:${wDoing.toFixed(1)}%"></div>
        </div>
      </div>`;
    }).join('') || '<div class="empty-state">Chưa có dữ liệu biểu đồ.</div>';
}

/* ==================== VIEW 4: DANH MỤC 13 MÃ KPI ==================== */
function renderCatalogView(tasks) {
  const countByKpi = {};
  tasks.forEach((t) => {
    const c = t.maKpi;
    if (!c) return;
    if (!countByKpi[c]) countByKpi[c] = { total: 0, direct: 0 };
    countByKpi[c].total++;
    if (t.phanCong === 'Giao trực tiếp') countByKpi[c].direct++;
  });

  document.getElementById('catalogGrid').innerHTML = state.catalog
    .map((k) => {
      const cnt = countByKpi[k.ma_kpi] || { total: 0, direct: 0 };
      return `
      <div class="catalog-card" data-jump-kpi="${esc(k.ma_kpi)}">
        <div class="catalog-top">
          <span class="kpi-chip">${esc(k.ma_kpi)}</span>
          <span class="muted-xs"><strong>${Number(k.gio_chuan_1_ho_so).toFixed(2)} giờ</strong> / hồ sơ</span>
        </div>
        <div class="catalog-name">${esc(k.ten_nhiem_vu)}</div>
        <div class="catalog-meta"><strong>Đầu ra:</strong> ${esc(k.san_pham_dau_ra)}</div>
        <div class="catalog-meta" style="display:flex;justify-content:space-between;gap:8px;margin-top:auto;padding-top:6px;border-top:1px solid var(--line)">
          <span>${esc((k.vtvl_ap_dung || []).join(', '))}</span>
          <strong>${cnt.direct} trực tiếp · ${cnt.total} tổng</strong>
        </div>
      </div>`;
    })
    .join('');

  document.querySelectorAll('[data-jump-kpi]').forEach((card) => {
    card.addEventListener('click', () => {
      resetTaskFilters();
      document.getElementById('assignFilter').value = '';
      document.getElementById('kpiFilter').value = card.dataset.jumpKpi;
      switchView('tasks');
      renderAll();
    });
  });
}

/* ==================== NGĂN KÉO CHI TIẾT (DRAWER) ==================== */
function openDrawer(docId) {
  state.activeDocId = docId;
  renderDrawer(docId);
  document.getElementById('drawerBackdrop').hidden = false;
  const drawer = document.getElementById('detailDrawer');
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
}

function closeDrawer() {
  state.activeDocId = null;
  document.getElementById('drawerBackdrop').hidden = true;
  const drawer = document.getElementById('detailDrawer');
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
}

function renderDrawer(docId) {
  const tasks = getMergedTasks();
  const t = tasks.find((x) => String(x.docId) === String(docId));
  if (!t) return;

  document.getElementById('drawerCode').textContent = `${t.soKyHieu || 'Đầu việc mới'} · ${t.vaiTro} · ${t.maKpi} (${Number(t.gioChuan || 0).toFixed(2)} giờ)`;
  document.getElementById('drawerTitle').textContent = t.trichYeu;

  const filesHtml = (t.files || []).length
    ? `<div class="file-list">${t.files.map((f) => `<div class="file-row"><span>${esc(f)}</span></div>`).join('')}</div>`
    : '<div class="muted-xs">Không có tệp đính kèm.</div>';

  const draftHtml = t.draftFilePath
    ? `
      <div class="detail-block">
        <h3>Văn bản dự thảo tham mưu (chuẩn Nghị định 30)</h3>
        <div class="draft-card-box">
          <div class="draft-card-title">${esc(t.draftFileName || 'Dự thảo tham mưu.docx')}</div>
          ${t.draftLabel ? `<div class="muted-xs">${esc(t.draftLabel)}</div>` : ''}
          <div class="muted-xs" style="word-break:break-all">${esc(t.draftFilePath)}</div>
          <div class="draft-card-actions">
            <a class="btn btn-primary btn-sm" href="${esc(t.draftFileUrl)}" data-draft-path="${esc(t.draftFilePath || '')}" target="_blank">Mở / Tải dự thảo (.docx)</a>
            <button class="btn btn-outline btn-sm" id="copyDraftPathBtn" type="button">Sao chép đường dẫn file</button>
            ${t.draftFolderUrl ? `<a class="btn btn-outline btn-sm" href="${esc(t.draftFolderUrl)}" target="_blank">Mở thư mục dự thảo</a>` : ''}
          </div>
        </div>
      </div>`
    : '';

  const driveHtml = t.driveFolderPath
    ? `
      <div class="detail-block">
        <h3>Thư mục lưu trên Google Drive</h3>
        <div class="drive-box">
          <span>${esc(t.driveFolderPath)}</span>
          <button class="btn btn-outline btn-sm" id="copyDrivePathBtn" type="button">Sao chép</button>
        </div>
      </div>`
    : '';

  document.getElementById('drawerBody').innerHTML = `
    <div class="detail-grid">
      <div><span>Cơ quan ban hành</span><strong>${esc(t.donViBH || '--')}</strong></div>
      <div><span>Ngày đến / Ngày VB</span><strong>${esc(t.ngayDen || '--')} / ${esc(t.ngayVB || '--')}</strong></div>
      <div><span>Số đến / Mã QLVB</span><strong>${esc(t.soDen || '--')} · #${esc(t.docId)}</strong></div>
      <div><span>Cảnh báo thời hạn</span><span class="due-tag ${t.dueInfo.cls}" style="margin-top:2px">${esc(t.dueInfo.label)}</span></div>
    </div>

    ${t.chiDaoLanhDao ? `
    <div class="detail-block">
      <h3>Ý kiến chỉ đạo của lãnh đạo</h3>
      <div class="detail-box directive">${esc(t.chiDaoLanhDao)}</div>
    </div>` : ''}

    ${draftHtml}

    <div class="detail-block">
      <h3>Nội dung nhiệm vụ cụ thể</h3>
      <div class="detail-box">${esc(t.nhiemVuCuThe || t.trichYeu)}</div>
    </div>

    <div class="detail-block">
      <h3>Cập nhật xử lý hàng ngày</h3>
      <div style="display:grid;gap:10px">
        <div class="form-row two-col">
          <div class="edit-field">
            <label for="drStatus">Trạng thái</label>
            <select id="drStatus">
              <option value="Chưa xử lý" ${t.trangThai === 'Chưa xử lý' ? 'selected' : ''}>Chưa xử lý</option>
              <option value="Đang xử lý" ${t.trangThai === 'Đang xử lý' ? 'selected' : ''}>Đang xử lý</option>
              <option value="Đã hoàn thành" ${t.trangThai === 'Đã hoàn thành' ? 'selected' : ''}>Đã hoàn thành</option>
            </select>
          </div>
          <div class="edit-field">
            <label for="drAssign">Phân công</label>
            <select id="drAssign">
              <option value="Giao trực tiếp" ${t.phanCong === 'Giao trực tiếp' ? 'selected' : ''}>Giao trực tiếp</option>
              <option value="Gửi chung phòng" ${t.phanCong === 'Gửi chung phòng' ? 'selected' : ''}>Gửi chung phòng</option>
            </select>
          </div>
        </div>

        <div class="form-row two-col">
          <div class="edit-field">
            <label for="drDeadline">Thời hạn xử lý</label>
            <input id="drDeadline" type="text" value="${esc(t.hanXuLy)}" placeholder="VD: 28/12/2026" />
          </div>
          <div class="edit-field">
            <label for="drDoneDate">Ngày hoàn thành</label>
            <input id="drDoneDate" type="text" value="${esc(t.ngayHoanThanh)}" placeholder="dd/mm/yyyy" />
          </div>
        </div>

        <div class="edit-field">
          <label for="drResult">Ghi chú / Kết quả xử lý (số công văn trả lời, ngày gửi...)</label>
          <textarea id="drResult" rows="3" placeholder="VD: Đã tham mưu CV số .../UBND-VHXH gửi Sở KH&CN ngày 26/12/2026">${esc(t.ketQua)}</textarea>
        </div>
      </div>
    </div>

    <div class="detail-block">
      <h3>Tệp đính kèm (${(t.files || []).length})</h3>
      ${filesHtml}
    </div>

    ${driveHtml}
  `;

  document.getElementById('drStatus').addEventListener('change', (e) => saveEdit(t.docId, 'trangThai', e.target.value));
  document.getElementById('drAssign').addEventListener('change', (e) => saveEdit(t.docId, 'phanCong', e.target.value));
  document.getElementById('drDeadline').addEventListener('change', (e) => saveEdit(t.docId, 'hanXuLy', e.target.value));
  document.getElementById('drDoneDate').addEventListener('change', (e) => saveEdit(t.docId, 'ngayHoanThanh', e.target.value));
  document.getElementById('drResult').addEventListener('change', (e) => saveEdit(t.docId, 'ketQua', e.target.value));

  const copyDraftBtn = document.getElementById('copyDraftPathBtn');
  if (copyDraftBtn) {
    copyDraftBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(t.draftFilePath);
        showToast('Đã sao chép đường dẫn tệp dự thảo Word');
      } catch {
        showToast('Hãy bôi đen và copy đường dẫn thủ công');
      }
    });
  }

  const copyBtn = document.getElementById('copyDrivePathBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(t.driveFolderPath);
        showToast('Đã sao chép đường dẫn thư mục Google Drive');
      } catch {
        showToast('Hãy bôi đen và copy đường dẫn thủ công');
      }
    });
  }
}

/* ==================== BỘ LỌC NHANH & THÊM ĐẦU VIỆC ==================== */
function resetTaskFilters() {
  state.recentOnly = false;
  document.getElementById('searchInput').value = '';
  document.getElementById('clearSearchBtn').hidden = true;
  document.getElementById('assignFilter').value = 'Giao trực tiếp';
  document.getElementById('deadlineFilter').value = '';
  document.getElementById('roleFilter').value = '';
  document.getElementById('kpiFilter').value = '';
  document.getElementById('statusFilter').value = '';
  document.getElementById('sortSelect').value = 'urgency';
}

function applyQuickFilter(kind) {
  resetTaskFilters();
  if (kind === 'doing-drafts') {
    document.getElementById('assignFilter').value = '';
    document.getElementById('statusFilter').value = 'Đang xử lý';
  } else if (kind === 'soon') {
    document.getElementById('assignFilter').value = 'Giao trực tiếp';
    document.getElementById('deadlineFilter').value = 'soon7';
  } else if (kind === 'overdue') {
    document.getElementById('assignFilter').value = 'Giao trực tiếp';
    document.getElementById('deadlineFilter').value = 'overdue';
  } else if (kind === 'xlc-open') {
    document.getElementById('assignFilter').value = '';
    document.getElementById('roleFilter').value = 'XLC';
    document.getElementById('statusFilter').value = 'Chưa xử lý';
  } else if (kind === 'recent') {
    document.getElementById('assignFilter').value = '';
    state.recentOnly = true;
    document.getElementById('sortSelect').value = 'newest';
  }
  switchView('tasks');
  renderAll();
}

function openAddModal() {
  const sel = document.getElementById('modalKpiSelect');
  sel.innerHTML = state.catalog
    .map((k) => `<option value="${esc(k.ma_kpi)}">${esc(k.ma_kpi)} (${Number(k.gio_chuan_1_ho_so).toFixed(2)}h)</option>`)
    .join('');
  document.getElementById('addModalBackdrop').hidden = false;
}

function closeAddModal() {
  document.getElementById('addModalBackdrop').hidden = true;
  document.getElementById('addTaskForm').reset();
}

/* ==================== XUẤT & SAO LƯU ==================== */
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportCsv() {
  const tasks = getMergedTasks();
  const headers = [
    'STT', 'Ma_KPI', 'Phan_Cong', 'Vai_Tro', 'So_Ky_Hieu', 'So_Den',
    'Ngay_Den', 'Don_Vi_BH', 'Trich_Yeu', 'Chi_Dao_Lanh_Dao',
    'Nhiem_Vu_Cu_The', 'Thoi_Han', 'Canh_Bao_Han', 'Gio_Chuan', 'Trang_Thai', 'Ngay_Hoan_Thanh', 'Ket_Qua'
  ];
  const escCsv = (v) => '"' + String(v || '').replace(/"/g, '""') + '"';
  const lines = [headers.join(',')].concat(
    tasks.map((t, i) => [
      i + 1, t.maKpi, t.phanCong, t.vaiTro, t.soKyHieu, t.soDen,
      t.ngayDen, t.donViBH, t.trichYeu, t.chiDaoLanhDao,
      t.nhiemVuCuThe, t.hanXuLy, t.dueInfo.label, t.gioChuan, t.trangThai, t.ngayHoanThanh, t.ketQua
    ].map(escCsv).join(','))
  );
  downloadFile(`Cong_Viec_KPI_QLVB_${getTodayStr().replace(/\//g, '-')}.csv`, '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8;');
  showToast('Đã xuất file Excel (CSV)');
}

function renderAll() {
  const tasks = getMergedTasks();
  renderSidebarCounts(tasks);
  renderTodayView(tasks);
  renderTasksView(tasks);
  renderKpiView(tasks);
  renderCatalogView(tasks);
}

/* ==================== KHỞI TẠO SỰ KIỆN ==================== */
function setupEvents() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('.quick-link').forEach((btn) => {
    btn.addEventListener('click', () => applyQuickFilter(btn.dataset.quick));
  });

  document.getElementById('openSidebarBtn').addEventListener('click', openMobileSidebar);
  document.getElementById('closeSidebarBtn').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);

  document.querySelectorAll('#priorityTabGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.priorityTab = btn.dataset.priority;
      document.querySelectorAll('#priorityTabGroup .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderTodayView(getMergedTasks());
    });
  });

  document.getElementById('viewAllDirectBtn').addEventListener('click', () => {
    resetTaskFilters();
    document.getElementById('assignFilter').value = 'Giao trực tiếp';
    switchView('tasks');
    renderAll();
  });

  // Sự kiện click trong danh sách ưu tiên (mở drawer hoặc tick hoàn thành)
  document.getElementById('priorityList').addEventListener('click', (e) => {
    if (e.target.closest('[data-stop-prop]')) return;
    const toggleBtn = e.target.closest('[data-toggle-done]');
    if (toggleBtn) {
      e.stopPropagation();
      const id = toggleBtn.dataset.toggleDone;
      const t = getMergedTasks().find((x) => String(x.docId) === String(id));
      if (t) {
        saveEdit(id, 'trangThai', t.trangThai === 'Đã hoàn thành' ? 'Chưa xử lý' : 'Đã hoàn thành');
      }
      return;
    }
    const item = e.target.closest('.priority-item');
    if (item) openDrawer(item.dataset.docId);
  });

  // Sự kiện trong bảng danh sách
  document.getElementById('taskBody').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-inline-status]');
    if (sel) {
      saveEdit(sel.dataset.inlineStatus, 'trangThai', sel.value);
    }
  });

  document.getElementById('taskBody').addEventListener('click', (e) => {
    if (e.target.closest('select') || e.target.closest('[data-stop-prop]')) return;
    const btn = e.target.closest('[data-open-drawer]');
    if (btn) {
      openDrawer(btn.dataset.openDrawer);
      return;
    }
    const tr = e.target.closest('tr[data-row-doc]');
    if (tr) openDrawer(tr.dataset.rowDoc);
  });

  // Sự kiện trong Kanban
  document.getElementById('kanbanContainer').addEventListener('click', (e) => {
    if (e.target.closest('[data-stop-prop]')) return;
    const moveBtn = e.target.closest('[data-move-doc]');
    if (moveBtn) {
      e.stopPropagation();
      saveEdit(moveBtn.dataset.moveDoc, 'trangThai', moveBtn.dataset.moveTo);
      return;
    }
    const card = e.target.closest('[data-open-drawer]');
    if (card) openDrawer(card.dataset.openDrawer);
  });

  // Chế độ bảng / Kanban
  document.querySelectorAll('#viewModeGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewMode = btn.dataset.mode;
      document.querySelectorAll('#viewModeGroup .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderTasksView(getMergedTasks());
    });
  });

  // Bộ lọc tìm kiếm
  const searchInput = document.getElementById('searchInput');
  const clearBtn = document.getElementById('clearSearchBtn');
  searchInput.addEventListener('input', () => {
    clearBtn.hidden = !searchInput.value;
    state.recentOnly = false;
    renderTasksView(getMergedTasks());
  });
  clearBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearBtn.hidden = true;
    renderTasksView(getMergedTasks());
  });

  ['assignFilter', 'deadlineFilter', 'roleFilter', 'kpiFilter', 'statusFilter', 'sortSelect'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      state.recentOnly = false;
      renderTasksView(getMergedTasks());
    });
  });

  ['periodType', 'periodValue', 'reportScope'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => renderKpiView(getMergedTasks()));
  });

  // Ghi chú nhanh trong ngày
  const notesEl = document.getElementById('dailyNotes');
  notesEl.value = localStorage.getItem(DAILY_NOTES_KEY) || '';
  notesEl.addEventListener('input', () => {
    localStorage.setItem(DAILY_NOTES_KEY, notesEl.value);
    document.getElementById('noteSavedStatus').textContent = 'Đã lưu ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  });

  // Drawer
  document.getElementById('closeDrawerBtn').addEventListener('click', closeDrawer);
  document.getElementById('drawerBackdrop').addEventListener('click', closeDrawer);

  // Modal thêm đầu việc
  document.getElementById('openAddModalBtn').addEventListener('click', openAddModal);
  document.getElementById('closeAddModalBtn').addEventListener('click', closeAddModal);
  document.getElementById('cancelAddModalBtn').addEventListener('click', closeAddModal);
  document.getElementById('addTaskForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const maKpi = String(fd.get('maKpi') || 'CXKH.015');
    const kinfo = state.catalogMap[maKpi] || {};
    const newTask = {
      docId: 'CUSTOM_' + Date.now(),
      soDen: '',
      soKyHieu: String(fd.get('soKyHieu') || '').trim(),
      ngayVB: getTodayStr(),
      ngayDen: getTodayStr(),
      donViBH: String(fd.get('donViBH') || '').trim(),
      vaiTro: String(fd.get('vaiTro') || 'XLC'),
      phanCong: 'Giao trực tiếp',
      maKpi,
      tenKpi: kinfo.ten_nhiem_vu || '',
      vtvl: (kinfo.vtvl_ap_dung || []).join(', '),
      gioChuan: kinfo.gio_chuan_1_ho_so || 1,
      trichYeu: String(fd.get('trichYeu') || '').trim(),
      chiDaoLanhDao: 'Đầu việc thêm trực tiếp trên Bàn điều hành',
      nhiemVuCuThe: String(fd.get('nhiemVuCuThe') || fd.get('trichYeu') || '').trim(),
      hanXuLy: String(fd.get('hanXuLy') || '').trim(),
      trangThai: 'Chưa xử lý',
      ketQua: '',
      files: []
    };
    const custom = loadCustomTasks();
    custom.unshift(newTask);
    localStorage.setItem(CUSTOM_TASKS_KEY, JSON.stringify(custom));
    closeAddModal();
    renderAll();
    showToast('Đã thêm đầu việc mới vào danh sách');
  });

  // Xuất / Sao lưu / Khôi phục / In
  document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);
  document.getElementById('printBtn').addEventListener('click', () => window.print());
  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const payload = {
      updatedAt: getTodayStr(),
      edits: loadEdits(),
      customTasks: loadCustomTasks(),
      dailyNotes: localStorage.getItem(DAILY_NOTES_KEY) || '',
      tasks: getMergedTasks()
    };
    downloadFile(`Backup_QLVB_KPI_${getTodayStr().replace(/\//g, '-')}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8;');
    showToast('Đã tải tệp sao lưu JSON');
  });

  document.getElementById('importJsonInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.edits) localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.edits));
      if (Array.isArray(parsed.customTasks)) localStorage.setItem(CUSTOM_TASKS_KEY, JSON.stringify(parsed.customTasks));
      if (typeof parsed.dailyNotes === 'string') {
        localStorage.setItem(DAILY_NOTES_KEY, parsed.dailyNotes);
        document.getElementById('dailyNotes').value = parsed.dailyNotes;
      }
      renderAll();
      showToast('Đã khôi phục dữ liệu từ tệp JSON');
    } catch {
      showToast('Tệp JSON không hợp lệ');
    }
    e.target.value = '';
  });

  document.getElementById('resetEditsBtn').addEventListener('click', () => {
    if (confirm('Bạn có chắc muốn xóa các chỉnh sửa tạm trên trình duyệt để quay về dữ liệu gốc từ QLVB?')) {
      localStorage.removeItem(STORAGE_KEY);
      renderAll();
      showToast('Đã đặt lại về dữ liệu gốc');
    }
  });

  document.addEventListener('click', async (e) => {
    const draftLink = e.target.closest('a.draft-pill, a[data-draft-path]');
    if (!draftLink) return;
    if (window.location.protocol !== 'file:') {
      e.preventDefault();
      const winPath = draftLink.dataset.draftPath || '';
      if (winPath) {
        try {
          await navigator.clipboard.writeText(winPath);
          showToast('Đã sao chép đường dẫn file Word trên Drive — dán vào File Explorer hoặc Win+R để mở!');
        } catch {
          showToast('Hãy mở chi tiết để sao chép đường dẫn file trên Google Drive');
        }
      }
    }
  });

  // Phím Escape đóng ngăn kéo / hộp thoại
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDrawer();
      closeAddModal();
      closeMobileSidebar();
    }
  });
}

async function loadData() {
  let tasksPayload = null;
  let catPayload = null;
  try {
    const [tResp, cResp] = await Promise.all([
      fetch('data/tasks.json', { cache: 'no-store' }),
      fetch('data/kpi-catalog.json', { cache: 'no-store' })
    ]);
    if (tResp.ok && cResp.ok) {
      tasksPayload = await tResp.json();
      catPayload = await cResp.json();
    }
  } catch {
    // Khi mở trực tiếp index.html theo giao thức file://, dùng gói dữ liệu nhúng từ data/bundle.js
  }
  if (!tasksPayload && window.__QLVB_TASKS__) tasksPayload = window.__QLVB_TASKS__;
  if (!catPayload && window.__QLVB_CATALOG__) catPayload = window.__QLVB_CATALOG__;

  if (!tasksPayload) {
    throw new Error('Không tìm thấy dữ liệu văn bản (data/tasks.json hoặc data/bundle.js)');
  }

  state.baseTasks = Array.isArray(tasksPayload) ? tasksPayload : (tasksPayload.tasks || []);
  state.updatedAt = tasksPayload.updatedAt || '--';
  state.catalog = (catPayload && catPayload.danh_muc_kpi) || [];
  state.catalog.forEach((k) => {
    state.catalogMap[k.ma_kpi] = k;
  });
}

async function init() {
  document.getElementById('todayDateText').textContent = formatVietnameseToday();
  setupEvents();
  try {
    await loadData();
    document.getElementById('lastUpdated').textContent = state.updatedAt;
    renderAll();
  } catch (err) {
    document.getElementById('priorityList').innerHTML = `<div class="empty-state">Lỗi tải dữ liệu: ${esc(err.message)}</div>`;
  }
}

init();
