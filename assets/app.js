const STORAGE_KEY = 'thbao84_qlvb_kpi_edits_v1';

let state = {
  tasks: [],
  catalog: [],
  updatedAt: '--'
};

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(edits));
  renderAll();
}

window.saveEdit = saveEdit;

function getMergedTasks() {
  const edits = loadEdits();
  return state.tasks.map((t) => {
    const e = edits[t.docId] || {};
    return {
      ...t,
      hanXuLy: e.hanXuLy !== undefined ? e.hanXuLy : t.hanXuLy,
      trangThai: e.trangThai !== undefined ? e.trangThai : t.trangThai,
      ketQua: e.ketQua !== undefined ? e.ketQua : t.ketQua
    };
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

function renderStats(tasks) {
  const total = tasks.length;
  const directCount = tasks.filter((t) => t.phanCong === 'Giao trực tiếp').length;
  const xlcCount = tasks.filter((t) => t.vaiTro === 'XLC').length;
  const doneCount = tasks.filter((t) => t.trangThai === 'Đã hoàn thành').length;
  const totalHours = tasks.reduce((s, t) => s + (Number(t.gioChuan) || 0), 0);

  document.getElementById('statsGrid').innerHTML = `
    <div class="stat-card">
      <div class="stat-label">Tổng văn bản đến chờ xử lý</div>
      <div class="stat-value">${total}</div>
      <div class="stat-sub">Giao trực tiếp: <strong>${directCount}</strong> · Chung phòng: ${total - directCount}</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Xử lý chính (XLC)</div>
      <div class="stat-value" style="color:#b91c1c">${xlcCount}</div>
      <div class="stat-sub">Phối hợp (PH): ${total - xlcCount} văn bản</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Tiến độ hoàn thành</div>
      <div class="stat-value" style="color:#047857">${doneCount}/${total}</div>
      <div class="stat-sub">Còn lại: ${total - doneCount} nhiệm vụ</div>
    </div>
    <div class="stat-card">
      <div class="stat-label">Tổng giờ chuẩn KPI (Biểu 3)</div>
      <div class="stat-value" style="color:#0284c7">${totalHours.toFixed(1)}</div>
      <div class="stat-sub">Quy đổi theo định mức từng mã nhiệm vụ</div>
    </div>
  `;
}

function renderTasksTable(tasks) {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const fa = document.getElementById('assignFilter').value;
  const fk = document.getElementById('kpiFilter').value;
  const fr = document.getElementById('roleFilter').value;
  const fs = document.getElementById('statusFilter').value;

  const filtered = tasks.filter((t) => {
    if (fa && t.phanCong !== fa) return false;
    if (fk && t.maKpi !== fk) return false;
    if (fr && t.vaiTro !== fr) return false;
    if (fs && t.trangThai !== fs) return false;
    if (q) {
      const hay = [
        t.soKyHieu,
        t.soDen,
        t.trichYeu,
        t.chiDaoLanhDao,
        t.nhiemVuCuThe,
        t.maKpi,
        t.donViBH,
        t.hanXuLy
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  document.getElementById('resultCount').innerHTML = `Đang hiển thị <strong>${filtered.length}</strong> / ${tasks.length} nhiệm vụ`;

  document.getElementById('taskBody').innerHTML =
    filtered
      .map((t, idx) => {
        const roleBadge =
          t.vaiTro === 'XLC'
            ? '<span class="badge badge-xlc">XLC</span>'
            : '<span class="badge badge-ph">PH</span>';
        const assignBadge =
          t.phanCong === 'Giao trực tiếp'
            ? '<span class="badge badge-direct">Đích danh</span>'
            : '<span class="badge badge-room">Chung phòng</span>';
        const statusCls =
          t.trangThai === 'Đã hoàn thành'
            ? 'badge-done'
            : t.trangThai === 'Đang xử lý'
              ? 'badge-doing'
              : 'badge-todo';
        const filesList = (t.files || []).map((f) => `<div>• ${esc(f)}</div>`).join('');

        return `
        <tr>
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
          </td>
          <td>
            <select class="editable-select ${statusCls}" onchange="saveEdit('${esc(t.docId)}','trangThai',this.value)">
              <option value="Chưa xử lý" ${t.trangThai === 'Chưa xử lý' ? 'selected' : ''}>Chưa xử lý</option>
              <option value="Đang xử lý" ${t.trangThai === 'Đang xử lý' ? 'selected' : ''}>Đang xử lý</option>
              <option value="Đã hoàn thành" ${t.trangThai === 'Đã hoàn thành' ? 'selected' : ''}>Đã hoàn thành</option>
            </select>
          </td>
          <td>
            <textarea class="editable-input" placeholder="Nhập kết quả xử lý..." onchange="saveEdit('${esc(t.docId)}','ketQua',this.value)">${esc(t.ketQua)}</textarea>
          </td>
          <td>
            <div class="doc-meta">${filesList || 'Không có tệp'}</div>
          </td>
        </tr>`;
      })
      .join('') ||
    '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:28px">Không tìm thấy nhiệm vụ phù hợp bộ lọc.</td></tr>';
}

function renderOverview(tasks) {
  const kpiMap = {};
  tasks.forEach((t) => {
    const code = t.maKpi || 'KHÁC';
    if (!kpiMap[code]) {
      kpiMap[code] = { count: 0, direct: 0, hours: 0, name: t.tenKpi || '' };
    }
    kpiMap[code].count++;
    if (t.phanCong === 'Giao trực tiếp') kpiMap[code].direct++;
    kpiMap[code].hours += Number(t.gioChuan) || 0;
  });

  const rows = Object.entries(kpiMap).sort((a, b) => b[1].count - a[1].count);
  const maxCount = Math.max(1, ...rows.map((x) => x[1].count));

  document.getElementById('kpiBreakdown').innerHTML = rows
    .map(
      ([code, info]) => `
      <div class="kpi-bar-row">
        <div class="kpi-bar-head">
          <span><strong>${esc(code)}</strong> — ${esc(info.name).slice(0, 62)}${info.name.length > 62 ? '...' : ''}</span>
          <span><strong>${info.count}</strong> VB (Đích danh: ${info.direct} · ${info.hours.toFixed(1)}h)</span>
        </div>
        <div class="kpi-bar-track">
          <div class="kpi-bar-fill" style="width:${(info.count / maxCount) * 100}%"></div>
        </div>
      </div>`
    )
    .join('');

  const total = tasks.length || 1;
  const statuses = [
    { label: 'Chưa xử lý', color: '#d97706' },
    { label: 'Đang xử lý', color: '#2563eb' },
    { label: 'Đã hoàn thành', color: '#059669' }
  ];

  document.getElementById('statusBreakdown').innerHTML = statuses
    .map((st) => {
      const list = tasks.filter((t) => t.trangThai === st.label);
      const pct = Math.round((list.length / total) * 100);
      const hrs = list.reduce((s, t) => s + (Number(t.gioChuan) || 0), 0);
      return `
        <div class="kpi-bar-row">
          <div class="kpi-bar-head">
            <span><strong>${st.label}</strong></span>
            <span>${list.length} VB (${pct}% · ${hrs.toFixed(1)} giờ chuẩn)</span>
          </div>
          <div class="kpi-bar-track">
            <div class="kpi-bar-fill" style="width:${pct}%;background:${st.color}"></div>
          </div>
        </div>`;
    })
    .join('');

  const urgent = tasks
    .filter(
      (t) =>
        t.phanCong === 'Giao trực tiếp' &&
        t.trangThai !== 'Đã hoàn thành' &&
        t.hanXuLy &&
        t.hanXuLy !== 'Theo tiến độ văn bản'
    )
    .slice(0, 8);

  document.getElementById('urgentList').innerHTML =
    urgent
      .map(
        (t) => `
        <div class="urgent-item">
          <div><span class="badge badge-kpi">${esc(t.maKpi)}</span> <strong>${esc(t.soKyHieu)}</strong> · Hạn: <strong>${esc(t.hanXuLy)}</strong></div>
          <div class="doc-meta" style="margin-top:3px">${esc(t.nhiemVuCuThe)}</div>
        </div>`
      )
      .join('') || '<div class="doc-meta">Không có nhiệm vụ nào sắp đến hạn.</div>';
}

function renderCatalog() {
  document.getElementById('catalogBody').innerHTML = state.catalog
    .map(
      (k) => `
      <tr>
        <td><span class="badge badge-kpi">${esc(k.ma_kpi)}</span></td>
        <td>${esc((k.vtvl_ap_dung || []).join(', '))}</td>
        <td>${esc(k.nhom_nhiem_vu)}</td>
        <td>${esc(k.ten_nhiem_vu)}</td>
        <td>${esc(k.san_pham_dau_ra)}</td>
        <td><strong>${Number(k.gio_chuan_1_ho_so || 0).toFixed(2)}h</strong></td>
      </tr>`
    )
    .join('');
}

function renderAll() {
  const tasks = getMergedTasks();
  populateKpiFilter(tasks);
  renderStats(tasks);
  renderTasksTable(tasks);
  renderOverview(tasks);
  renderCatalog();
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

  ['searchInput', 'assignFilter', 'kpiFilter', 'roleFilter', 'statusFilter'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderAll);
    document.getElementById(id).addEventListener('change', renderAll);
  });

  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    const tasks = getMergedTasks();
    const headers = [
      'STT', 'Ma_KPI', 'Phan_Cong', 'Vai_Tro', 'So_Ky_Hieu', 'So_Den',
      'Ngay_Den', 'Don_Vi_BH', 'Trich_Yeu', 'Chi_Dao_Lanh_Dao',
      'Nhiem_Vu_Cu_The', 'Thoi_Han', 'Gio_Chuan', 'Trang_Thai', 'Ket_Qua'
    ];
    const escCsv = (v) => '"' + String(v || '').replace(/"/g, '""') + '"';
    const lines = [headers.join(',')].concat(
      tasks.map((t, i) =>
        [
          i + 1, t.maKpi, t.phanCong, t.vaiTro, t.soKyHieu, t.soDen,
          t.ngayDen, t.donViBH, t.trichYeu, t.chiDaoLanhDao,
          t.nhiemVuCuThe, t.hanXuLy, t.gioChuan, t.trangThai, t.ketQua
        ]
          .map(escCsv)
          .join(',')
      )
    );
    downloadFile('Theo_doi_Cong_viec_KPI_QLVB.csv', '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8;');
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const tasks = getMergedTasks();
    downloadFile('tasks.json', JSON.stringify(tasks, null, 2), 'application/json;charset=utf-8;');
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

    if (Array.isArray(tasksPayload)) {
      state.tasks = tasksPayload;
      state.updatedAt = new Date().toLocaleString('vi-VN');
    } else {
      state.tasks = tasksPayload.tasks || [];
      state.updatedAt = tasksPayload.updatedAt || '--';
    }
    state.catalog = catPayload.danh_muc_kpi || [];
    document.getElementById('lastUpdated').textContent = state.updatedAt;
    renderAll();
  } catch (err) {
    document.getElementById('resultCount').textContent = 'Lỗi tải dữ liệu: ' + err.message;
  }
}

init();
