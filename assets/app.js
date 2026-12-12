const STORAGE_KEY = 'thbao84_qlvb_kpi_edits_v2';

let state = {
  tasks: [],
  catalogMap: {},
  updatedAt: '--'
};

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getTodayStr() {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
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
  if (task.trangThai === 'Đã hoàn thành') {
    return { category: 'done', daysLeft: null, label: 'Đã xong', cls: 'due-safe', dueDate: parseVnDate(task.hanXuLy) };
  }
  const dueDate = parseVnDate(task.hanXuLy);
  if (!dueDate) {
    return { category: 'none', daysLeft: null, label: 'Chưa có mốc ngày', cls: 'due-none', dueDate: null };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((dueDate - today) / 86400000);
  if (diffDays < 0) {
    return { category: 'overdue', daysLeft: diffDays, label: `Quá hạn ${Math.abs(diffDays)} ngày`, cls: 'due-overdue', dueDate };
  }
  if (diffDays === 0) {
    return { category: 'soon3', daysLeft: 0, label: 'Hết hạn hôm nay!', cls: 'due-soon', dueDate };
  }
  if (diffDays <= 3) {
    return { category: 'soon3', daysLeft: diffDays, label: `Còn ${diffDays} ngày`, cls: 'due-soon', dueDate };
  }
  return { category: 'safe', daysLeft: diffDays, label: `Còn ${diffDays} ngày`, cls: 'due-safe', dueDate };
}

function loadEdits() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveEdit(docId, field, value) {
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
}

window.saveEdit = saveEdit;

function getMergedTasks() {
  const edits = loadEdits();
  return state.tasks.map((t) => {
    const e = edits[t.docId] || {};
    const merged = {
      ...t,
      hanXuLy: e.hanXuLy !== undefined ? e.hanXuLy : t.hanXuLy,
      trangThai: e.trangThai !== undefined ? e.trangThai : t.trangThai,
      ketQua: e.ketQua !== undefined ? e.ketQua : t.ketQua,
      ngayHoanThanh: e.ngayHoanThanh !== undefined ? e.ngayHoanThanh : (t.ngayHoanThanh || '')
    };
    merged.dueInfo = getDeadlineInfo(merged);
    return merged;
  });
}

function populateKpiFilter(tasks) {
  const sel = document.getElementById('kpiFilter');
  const current = sel.value;
  const codes = [...new Set(tasks.map((t) => t.maKpi).filter(Boolean))].sort();
  sel.innerHTML =
    '<option value="">Tất cả Mã KPI</option>' +
    codes.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  sel.value = current;
}

function renderStatsAndAlerts(tasks) {
  const total = tasks.length;
  const directTasks = tasks.filter((t) => t.phanCong === 'Giao trực tiếp');
  const xlcCount = tasks.filter((t) => t.vaiTro === 'XLC').length;
  const doneCount = tasks.filter((t) => t.trangThai === 'Đã hoàn thành').length;

  const urgentDirect = directTasks.filter(
    (t) => t.dueInfo.category === 'overdue' || t.dueInfo.category === 'soon3'
  );
  const overdueCnt = urgentDirect.filter((t) => t.dueInfo.category === 'overdue').length;
  const soonCnt = urgentDirect.filter((t) => t.dueInfo.category === 'soon3').length;

  document.getElementById('statsGrid').innerHTML = `
    <div class="stat-card">
      <div class="stat-label">Tổng văn bản chờ xử lý</div>
      <div class="stat-value">${total}</div>
      <div class="stat-sub">Giao trực tiếp: <strong>${directTasks.length}</strong> · Chung phòng: ${total - directTasks.length}</div>
    </div>
    <div class="stat-card clickable" id="urgentCard" title="Bấm để lọc các việc quá hạn hoặc còn ≤ 3 ngày">
      <div class="stat-label">Cảnh báo hạn (≤ 3 ngày)</div>
      <div class="stat-value" style="color:#dc2626">${urgentDirect.length}</div>
      <div class="stat-sub">Quá hạn: <strong>${overdueCnt}</strong> · Còn ≤ 3 ngày: <strong>${soonCnt}</strong></div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Xử lý chính (XLC)</div>
      <div class="stat-value" style="color:#b91c1c">${xlcCount}</div>
      <div class="stat-sub">Phối hợp (PH): ${total - xlcCount} văn bản</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Đã hoàn thành</div>
      <div class="stat-value" style="color:#047857">${doneCount}/${total}</div>
      <div class="stat-sub">Còn lại: ${total - doneCount} nhiệm vụ</div>
    </div>
  `;

  document.getElementById('urgentCard').addEventListener('click', () => {
    document.querySelector('[data-tab="tasks"]').click();
    document.getElementById('assignFilter').value = 'Giao trực tiếp';
    document.getElementById('deadlineFilter').value = 'urgent';
    renderAll();
  });

  const banner = document.getElementById('alertBanner');
  if (urgentDirect.length > 0) {
    const sorted = [...urgentDirect].sort((a, b) => (a.dueInfo.daysLeft ?? 99) - (b.dueInfo.daysLeft ?? 99));
    banner.style.display = 'block';
    banner.innerHTML = `
      <div class="alert-head">
        <div class="alert-title">Cảnh báo thời hạn: Có ${urgentDirect.length} văn bản giao trực tiếp đã quá hạn hoặc còn ≤ 3 ngày</div>
        <button class="btn small secondary" id="filterUrgentBtn">Lọc xem ngay</button>
      </div>
      <div class="alert-chips">
        ${sorted.slice(0, 8).map((t) => `
          <div class="alert-chip" onclick="filterByDoc('${esc(t.soKyHieu)}')">
            <strong>${esc(t.soKyHieu)}</strong>
            <span class="due-pill ${t.dueInfo.cls}" style="margin:0 4px">${esc(t.dueInfo.label)}</span>
            <span class="doc-meta">(${esc(t.hanXuLy)})</span>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('filterUrgentBtn').addEventListener('click', () => {
      document.querySelector('[data-tab="tasks"]').click();
      document.getElementById('assignFilter').value = 'Giao trực tiếp';
      document.getElementById('deadlineFilter').value = 'urgent';
      renderAll();
    });
  } else {
    banner.style.display = 'none';
  }
}

window.filterByDoc = function (soKyHieu) {
  document.querySelector('[data-tab="tasks"]').click();
  document.getElementById('searchInput').value = soKyHieu;
  document.getElementById('assignFilter').value = '';
  renderAll();
};

function renderTasksTable(tasks) {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const fa = document.getElementById('assignFilter').value;
  const fd = document.getElementById('deadlineFilter').value;
  const fk = document.getElementById('kpiFilter').value;
  const fr = document.getElementById('roleFilter').value;
  const fs = document.getElementById('statusFilter').value;

  const filtered = tasks.filter((t) => {
    if (fa && t.phanCong !== fa) return false;
    if (fk && t.maKpi !== fk) return false;
    if (fr && t.vaiTro !== fr) return false;
    if (fs && t.trangThai !== fs) return false;
    if (fd) {
      const cat = t.dueInfo.category;
      if (fd === 'urgent' && cat !== 'overdue' && cat !== 'soon3') return false;
      if (fd === 'overdue' && cat !== 'overdue') return false;
      if (fd === 'soon3' && cat !== 'soon3') return false;
      if (fd === 'safe' && cat !== 'safe') return false;
    }
    if (q) {
      const hay = [
        t.soKyHieu, t.soDen, t.trichYeu, t.chiDaoLanhDao,
        t.nhiemVuCuThe, t.maKpi, t.donViBH, t.hanXuLy
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  document.getElementById('resultCount').innerHTML = `Đang hiển thị <strong>${filtered.length}</strong> / ${tasks.length} nhiệm vụ`;

  document.getElementById('taskBody').innerHTML =
    filtered
      .map((t, idx) => {
        const roleBadge = t.vaiTro === 'XLC' ? '<span class="badge badge-xlc">XLC</span>' : '<span class="badge badge-ph">PH</span>';
        const assignBadge = t.phanCong === 'Giao trực tiếp' ? '<span class="badge badge-direct">Đích danh</span>' : '<span class="badge badge-room">Chung phòng</span>';
        const statusCls = t.trangThai === 'Đã hoàn thành' ? 'badge-done' : t.trangThai === 'Đang xử lý' ? 'badge-doing' : 'badge-todo';
        const rowCls = t.dueInfo.category === 'overdue' ? 'row-overdue' : t.dueInfo.category === 'soon3' ? 'row-soon' : '';
        const filesList = (t.files || []).map((f) => `<div>• ${esc(f)}</div>`).join('');

        return `
        <tr class="${rowCls}">
          <td>${idx + 1}</td>
          <td>
            <span class="badge badge-kpi">${esc(t.maKpi)}</span>
            <div style="margin-top:4px">${assignBadge}</div>
            <div class="doc-meta" style="margin-top:5px">${esc(t.vtvl || '')}</div>
            <div class="doc-meta">Định mức: <strong>${Number(t.gioChuan || 0).toFixed(2)}h</strong></div>
          </td>
          <td>
            <div><strong>${esc(t.soKyHieu)}</strong> ${roleBadge}</div>
            <div class="doc-meta">Số đến: ${esc(t.soDen)}</div>
            <div class="doc-meta">Ngày đến: ${esc(t.ngayDen)}</div>
            <div class="doc-meta">${esc(t.donViBH)}</div>
          </td>
          <td>
            <div class="doc-title">${esc(t.trichYeu)}</div>
            ${t.chiDaoLanhDao ? `<div class="leader-box"><strong>Chỉ đạo:</strong> ${esc(t.chiDaoLanhDao)}</div>` : ''}
          </td>
          <td><div>${esc(t.nhiemVuCuThe)}</div></td>
          <td>
            <input class="editable-input" value="${esc(t.hanXuLy)}" placeholder="VD: 20/12/2026" onchange="saveEdit('${esc(t.docId)}','hanXuLy',this.value)" />
            <div class="due-pill ${t.dueInfo.cls}">${esc(t.dueInfo.label)}</div>
          </td>
          <td>
            <select class="editable-select ${statusCls}" onchange="saveEdit('${esc(t.docId)}','trangThai',this.value)">
              <option value="Chưa xử lý" ${t.trangThai === 'Chưa xử lý' ? 'selected' : ''}>Chưa xử lý</option>
              <option value="Đang xử lý" ${t.trangThai === 'Đang xử lý' ? 'selected' : ''}>Đang xử lý</option>
              <option value="Đã hoàn thành" ${t.trangThai === 'Đã hoàn thành' ? 'selected' : ''}>Đã hoàn thành</option>
            </select>
            ${t.trangThai === 'Đã hoàn thành' ? `<input class="editable-input" style="margin-top:6px" value="${esc(t.ngayHoanThanh)}" placeholder="Ngày xong (dd/mm/yyyy)" onchange="saveEdit('${esc(t.docId)}','ngayHoanThanh',this.value)" />` : ''}
          </td>
          <td>
            <textarea class="editable-input" placeholder="Nhập kết quả xử lý..." onchange="saveEdit('${esc(t.docId)}','ketQua',this.value)">${esc(t.ketQua)}</textarea>
          </td>
          <td><div class="doc-meta">${filesList || 'Không có tệp'}</div></td>
        </tr>`;
      })
      .join('') ||
    '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:28px">Không tìm thấy nhiệm vụ phù hợp bộ lọc.</td></tr>';
}

function getTaskPeriodDate(task) {
  return parseVnDate(task.ngayHoanThanh) || parseVnDate(task.ngayDen);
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

function renderKpiEvaluation(tasks) {
  const scope = document.getElementById('reportScope').value;
  const scopedTasks = scope === 'direct' ? tasks.filter((t) => t.phanCong === 'Giao trực tiếp') : tasks;

  const now = new Date();
  const curDay = getTodayStr();
  const curMonth = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  const curQuarter = `Q${Math.ceil((now.getMonth() + 1) / 3)}/${now.getFullYear()}`;
  const curYear = String(now.getFullYear());

  const calcBox = (type, val) => {
    const list = scopedTasks.filter((t) => matchPeriod(getTaskPeriodDate(t), type, val));
    const done = list.filter((t) => t.trangThai === 'Đã hoàn thành');
    const hrs = done.reduce((s, t) => s + (Number(t.gioChuan) || 0), 0);
    const pct = list.length ? Math.round((done.length / list.length) * 100) : 0;
    return { total: list.length, done: done.length, hrs, pct };
  };

  const dBox = calcBox('day', curDay);
  const mBox = calcBox('month', curMonth);
  const qBox = calcBox('quarter', curQuarter);
  const yBox = calcBox('year', curYear);

  document.getElementById('periodCards').innerHTML = `
    <div class="period-card day">
      <div class="period-title">Trong Ngày (${curDay})</div>
      <div class="period-main">${dBox.done} / ${dBox.total} việc</div>
      <div class="period-sub">Tỷ lệ: <strong>${dBox.pct}%</strong> · Giờ chuẩn đạt: <strong>${dBox.hrs.toFixed(1)}h</strong></div>
    </div>
    <div class="period-card month">
      <div class="period-title">Trong Tháng (${curMonth})</div>
      <div class="period-main">${mBox.done} / ${mBox.total} việc</div>
      <div class="period-sub">Tỷ lệ: <strong>${mBox.pct}%</strong> · Giờ chuẩn đạt: <strong>${mBox.hrs.toFixed(1)}h</strong></div>
    </div>
    <div class="period-card quarter">
      <div class="period-title">Trong Quý (${curQuarter})</div>
      <div class="period-main">${qBox.done} / ${qBox.total} việc</div>
      <div class="period-sub">Tỷ lệ: <strong>${qBox.pct}%</strong> · Giờ chuẩn đạt: <strong>${qBox.hrs.toFixed(1)}h</strong></div>
    </div>
    <div class="period-card year">
      <div class="period-title">Cả Năm (${curYear})</div>
      <div class="period-main">${yBox.done} / ${yBox.total} việc</div>
      <div class="period-sub">Tỷ lệ: <strong>${yBox.pct}%</strong> · Giờ chuẩn đạt: <strong>${yBox.hrs.toFixed(1)}h</strong></div>
    </div>
  `;

  populatePeriodOptions(scopedTasks);
  const pType = document.getElementById('periodType').value;
  const pVal = document.getElementById('periodValue').value;
  const periodTasks = scopedTasks.filter((t) => matchPeriod(getTaskPeriodDate(t), pType, pVal));

  const kpiGroups = {};
  periodTasks.forEach((t) => {
    const code = t.maKpi || 'KHÁC';
    if (!kpiGroups[code]) {
      kpiGroups[code] = {
        name: t.tenKpi || (state.catalogMap[code]?.ten_nhiem_vu || ''),
        total: 0, done: 0, doing: 0, todo: 0, hoursDone: 0, hoursTotal: 0
      };
    }
    const g = kpiGroups[code];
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

  const rows = Object.entries(kpiGroups).sort((a, b) => b[1].total - a[1].total);
  let sumTotal = 0, sumDone = 0, sumDoing = 0, sumTodo = 0, sumHrsDone = 0;

  document.getElementById('kpiSummaryBody').innerHTML =
    rows
      .map(([code, g]) => {
        sumTotal += g.total; sumDone += g.done; sumDoing += g.doing; sumTodo += g.todo; sumHrsDone += g.hoursDone;
        const pct = g.total ? Math.round((g.done / g.total) * 100) : 0;
        return `
          <tr>
            <td><span class="badge badge-kpi">${esc(code)}</span></td>
            <td>${esc(g.name)}</td>
            <td><strong>${g.total}</strong></td>
            <td style="color:#047857"><strong>${g.done}</strong></td>
            <td style="color:#1d4ed8">${g.doing}</td>
            <td style="color:#b45309">${g.todo}</td>
            <td><strong>${pct}%</strong></td>
            <td><strong>${g.hoursDone.toFixed(2)}h</strong> <span class="doc-meta">/ ${g.hoursTotal.toFixed(1)}h</span></td>
          </tr>`;
      })
      .join('') ||
    '<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px">Không có dữ liệu trong kỳ đã chọn.</td></tr>';

  const sumPct = sumTotal ? Math.round((sumDone / sumTotal) * 100) : 0;
  document.getElementById('kpiSummaryFoot').innerHTML = `
    <tr>
      <td colspan="2">TỔNG CỘNG KỲ (${esc(pVal || '--')})</td>
      <td>${sumTotal}</td>
      <td style="color:#047857">${sumDone}</td>
      <td style="color:#1d4ed8">${sumDoing}</td>
      <td style="color:#b45309">${sumTodo}</td>
      <td>${sumPct}%</td>
      <td>${sumHrsDone.toFixed(2)}h</td>
    </tr>
  `;

  const maxCount = Math.max(1, ...rows.map((x) => x[1].total));
  document.getElementById('kpiBreakdown').innerHTML =
    rows
      .map(([code, g]) => `
        <div class="kpi-bar-row">
          <div class="kpi-bar-head">
            <span><strong>${esc(code)}</strong> — ${esc(g.name).slice(0, 72)}${g.name.length > 72 ? '...' : ''}</span>
            <span>Hoàn thành: <strong>${g.done}/${g.total}</strong> (${g.hoursDone.toFixed(1)}h / ${g.hoursTotal.toFixed(1)}h)</span>
          </div>
          <div class="kpi-bar-track">
            <div class="kpi-bar-fill" style="width:${(g.total / maxCount) * 100}%"></div>
          </div>
        </div>
      `)
      .join('') || '<div class="doc-meta">Chưa có dữ liệu.</div>';
}

function renderAll() {
  const tasks = getMergedTasks();
  populateKpiFilter(tasks);
  renderStatsAndAlerts(tasks);
  renderTasksTable(tasks);
  renderKpiEvaluation(tasks);
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

function setupEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  ['searchInput', 'assignFilter', 'deadlineFilter', 'kpiFilter', 'roleFilter', 'statusFilter'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderAll);
    document.getElementById(id).addEventListener('change', renderAll);
  });

  ['periodType', 'periodValue', 'reportScope'].forEach((id) => {
    document.getElementById(id).addEventListener('change', renderAll);
  });

  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    const tasks = getMergedTasks();
    const headers = [
      'STT', 'Ma_KPI', 'Phan_Cong', 'Vai_Tro', 'So_Ky_Hieu', 'So_Den',
      'Ngay_Den', 'Don_Vi_BH', 'Trich_Yeu', 'Chi_Dao_Lanh_Dao',
      'Nhiem_Vu_Cu_The', 'Thoi_Han', 'Canh_Bao_Han', 'Gio_Chuan', 'Trang_Thai', 'Ngay_Hoan_Thanh', 'Ket_Qua'
    ];
    const escCsv = (v) => '"' + String(v || '').replace(/"/g, '""') + '"';
    const lines = [headers.join(',')].concat(
      tasks.map((t, i) =>
        [
          i + 1, t.maKpi, t.phanCong, t.vaiTro, t.soKyHieu, t.soDen,
          t.ngayDen, t.donViBH, t.trichYeu, t.chiDaoLanhDao,
          t.nhiemVuCuThe, t.hanXuLy, t.dueInfo.label, t.gioChuan, t.trangThai, t.ngayHoanThanh, t.ketQua
        ].map(escCsv).join(',')
      )
    );
    downloadFile('Theo_doi_Cong_viec_KPI_QLVB.csv', '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8;');
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const tasks = getMergedTasks();
    downloadFile('tasks.json', JSON.stringify({ updatedAt: getTodayStr(), tasks }, null, 2), 'application/json;charset=utf-8;');
  });

  document.getElementById('resetEditsBtn').addEventListener('click', () => {
    if (confirm('Bạn có chắc muốn xóa các chỉnh sửa tạm trên trình duyệt để quay về dữ liệu gốc?')) {
      localStorage.removeItem(STORAGE_KEY);
      renderAll();
    }
  });
}

async function init() {
  setupEvents();
  try {
    const [tasksResp, catResp] = await Promise.all([
      fetch('data/tasks.json', { cache: 'no-store' }),
      fetch('data/kpi-catalog.json', { cache: 'no-store' })
    ]);
    const tasksPayload = await tasksResp.json();
    const catPayload = await catResp.json();

    state.tasks = Array.isArray(tasksPayload) ? tasksPayload : (tasksPayload.tasks || []);
    state.updatedAt = tasksPayload.updatedAt || '--';
    (catPayload.danh_muc_kpi || []).forEach((k) => {
      state.catalogMap[k.ma_kpi] = k;
    });
    document.getElementById('lastUpdated').textContent = state.updatedAt;
    renderAll();
  } catch (err) {
    document.getElementById('resultCount').textContent = 'Lỗi tải dữ liệu: ' + err.message;
  }
}

init();
