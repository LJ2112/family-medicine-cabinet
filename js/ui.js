/* ============================================================
   家庭小药箱 — UI 渲染层
   路由 · 页面渲染 · 组件 · 事件处理
   ============================================================ */

// -------- DOM 工具 --------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const el = (tag, attrs = {}, ...children) => {
  const e = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'className') e.className = v;
    else if (k === 'innerHTML') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.entries(v).forEach(([dk, dv]) => { e.dataset[dk] = dv; });
    else e.setAttribute(k, v);
  });
  children.forEach(c => {
    if (typeof c === 'string') e.appendChild(document.createTextNode(c));
    else if (c) e.appendChild(c);
  });
  return e;
};

// -------- Toast --------
function showToast(msg, type = '') {
  const existing = $('.toast');
  if (existing) existing.remove();

  const toast = el('div', { className: `toast toast--${type}` }, msg);
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    setTimeout(() => toast.remove(), 300);
  }, 2000);
}

// -------- 确认对话框 --------
function showConfirm(title, msg, icon = '⚠️', onConfirm, onCancel) {
  const overlay = el('div', { className: 'confirm-dialog' });
  const box = el('div', { className: 'confirm-dialog__box' },
    el('div', { className: 'confirm-dialog__icon' }, icon),
    el('div', { className: 'confirm-dialog__title' }, title),
    el('div', { className: 'confirm-dialog__msg' }, msg),
    el('div', { className: 'confirm-dialog__actions' },
      el('button', {
        className: 'btn btn--ghost',
        onClick: () => { overlay.remove(); if (onCancel) onCancel(); }
      }, '取消'),
      el('button', {
        className: 'btn btn--danger',
        onClick: () => { overlay.remove(); if (onConfirm) onConfirm(); }
      }, '确认')
    )
  );
  overlay.appendChild(box);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

// -------- 底部弹窗 --------
function showModal(title, contentFn) {
  const overlay = el('div', { className: 'modal-overlay' });
  const sheet = el('div', { className: 'modal-sheet' },
    el('div', { className: 'modal-sheet__title' }, title)
  );
  overlay.appendChild(sheet);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

  // 调用内容函数，传入 sheet
  contentFn(sheet, () => overlay.remove());

  document.body.appendChild(overlay);
}

// ============================================================
//  路由
// ============================================================

let currentPage = null;
let currentCleanup = null;

function navigate(hash) {
  location.hash = hash;
}

function getRoute() {
  const hash = location.hash.slice(1) || '/';
  const [path, queryString] = hash.split('?');
  const params = {};
  if (queryString) {
    queryString.split('&').forEach(pair => {
      const [k, v] = pair.split('=');
      params[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
  }
  return { path, params };
}

function renderPage() {
  // 清理上一页
  if (currentCleanup) {
    try { currentCleanup(); } catch (e) { /* ignore */ }
    currentCleanup = null;
  }

  const main = $('#view-container');
  if (!main) return;

  const { path, params } = getRoute();

  // 更新底部导航
  updateBottomNav(path);

  // 更新标题和返回按钮
  updateHeader(path, params);

  // 渲染页面
  let result;
  switch (true) {
    case path === '/' || path === '/dashboard':
      result = renderDashboard();
      break;
    case path === '/list':
      result = renderListPage(params);
      break;
    case path === '/add':
      result = renderFormPage(null, params);
      break;
    case path.startsWith('/edit/'):
      result = renderFormPage(path.split('/edit/')[1]);
      break;
    case path.startsWith('/detail/'):
      result = renderDetailPage(path.split('/detail/')[1]);
      break;
    case path === '/records':
      result = renderRecordsPage(params);
      break;
    case path === '/settings':
      result = renderSettingsPage();
      break;
    default:
      result = renderDashboard();
  }

  if (result && result.element) {
    main.innerHTML = '';
    main.appendChild(result.element);
    currentCleanup = result.cleanup || null;
  }
}

function updateHeader(path, params) {
  const backBtn = $('#btn-back');
  const title = $('#header-title');
  const actionBtn = $('#btn-header-action');

  const routes = {
    '/': { title: '🌸 家庭小药箱', showBack: false },
    '/dashboard': { title: '🌸 家庭小药箱', showBack: false },
    '/list': { title: '💊 药品清单', showBack: false },
    '/add': { title: '➕ 添加药品', showBack: true },
    '/records': { title: '📋 用药记录', showBack: false },
    '/settings': { title: '⚙️ 设置', showBack: false }
  };

  let config;
  if (path.startsWith('/edit/')) {
    config = { title: '✏️ 编辑药品', showBack: true };
  } else if (path.startsWith('/detail/')) {
    config = { title: '🔍 药品详情', showBack: true, showAction: true };
  } else {
    config = routes[path] || { title: '🌸 家庭小药箱', showBack: false };
  }

  title.textContent = config.title;
  backBtn.classList.toggle('u-hidden', !config.showBack);
  if (config.showAction) {
    actionBtn.classList.remove('u-hidden');
    actionBtn.textContent = '✏️';
    actionBtn.onclick = () => {
      const medId = path.split('/detail/')[1];
      navigate(`/edit/${medId}`);
    };
  } else {
    actionBtn.classList.add('u-hidden');
  }
}

function updateBottomNav(path) {
  const items = $$('.bottom-nav__item');
  const routeMap = {
    '/': 'dashboard', '/dashboard': 'dashboard',
    '/list': 'list', '/add': 'add',
    '/records': 'records', '/settings': 'settings'
  };
  const active = routeMap[path] || '';
  items.forEach(item => {
    const isActive = item.dataset.nav === active ||
      (item.dataset.nav === 'list' && path.startsWith('/detail/')) ||
      (item.dataset.nav === 'list' && path.startsWith('/edit/'));
    item.classList.toggle('bottom-nav__item--active', isActive);
  });
}

// ============================================================
//  组件：药品卡片
// ============================================================

function createMedicineCard(medicine) {
  const status = getMedicineStatus(medicine);
  const days = getDaysUntilExpiry(medicine);
  const statusClass = getStatusClass(status);
  const icon = getCategoryIcon(medicine.category);

  let expiryText;
  if (status === 'expired') {
    expiryText = `已过期 ${Math.abs(days)} 天`;
  } else if (status === 'out') {
    expiryText = '已用完';
  } else if (days <= 7) {
    expiryText = `还剩 ${days} 天过期`;
  } else if (days <= 30) {
    expiryText = `还剩 ${days} 天过期`;
  } else {
    expiryText = `有效期至 ${getFormattedExpiryDate(medicine)}`;
  }

  if (medicine.openedDate && medicine.openedExpiryDays) {
    expiryText += ' (已开封)';
  }

  const metaParts = [];
  if (medicine.specification) metaParts.push(medicine.specification);
  if (medicine.location) metaParts.push('📍' + medicine.location);

  return el('div', {
    className: 'medicine-card',
    dataset: { id: medicine.id },
    onClick: () => navigate(`/detail/${medicine.id}`)
  },
    el('div', { className: `medicine-card__dot medicine-card__dot--${statusClass}` }),
    el('div', { className: 'medicine-card__icon' }, icon),
    el('div', { className: 'medicine-card__info' },
      el('div', { className: 'medicine-card__name' }, medicine.name),
      el('div', { className: 'medicine-card__meta' }, metaParts.join(' · ')),
      el('span', { className: `medicine-card__expiry medicine-card__expiry--${statusClass}` }, expiryText)
    ),
    el('div', { className: 'medicine-card__qty' },
      el('div', { className: 'medicine-card__qty-num' }, String(medicine.quantity)),
      el('div', { className: 'medicine-card__qty-unit' }, medicine.unit)
    )
  );
}

// ============================================================
//  页面：仪表盘
// ============================================================

function renderDashboard() {
  const stats = getDashboardStats();
  const expiring = getExpiringMedicines(30).sort((a, b) => getDaysUntilExpiry(a) - getDaysUntilExpiry(b));
  const recentRecords = getRecentRecords(5);

  const container = el('div', {});

  // 欢迎横幅
  const hour = new Date().getHours();
  let greeting = '早上好 ☀️';
  if (hour >= 12 && hour < 18) greeting = '下午好 🌤️';
  if (hour >= 18) greeting = '晚上好 🌙';

  container.appendChild(
    el('div', { className: 'welcome-banner' },
      el('div', { className: 'welcome-banner__emoji' }, '💊'),
      el('div', { className: 'welcome-banner__text' },
        greeting + '！你的小药箱里有 ',
        el('span', { className: 'welcome-banner__highlight' }, String(stats.total)),
        ' 种药品'
      )
    )
  );

  // 扫码入口
  container.appendChild(createScanEntry(() => openScanner(handleScanResult)));

  // 搜索栏
  container.appendChild(
    el('div', { className: 'search-bar' },
      el('span', { className: 'search-bar__icon' }, '🔍'),
      el('input', {
        className: 'search-bar__input',
        type: 'search',
        placeholder: '搜索药品...',
        onInput: (e) => {
          const q = e.target.value;
          const results = searchMedicines(q);
          renderMedicineList(container.querySelector('.js-medicine-results'), results, '搜索结果');
        }
      })
    )
  );

  // 统计卡片
  const statItems = [
    { icon: '💊', value: stats.total, label: '全部药品', cls: 'total' },
    { icon: '⏰', value: stats.expiring, label: '即将过期', cls: 'expiring' },
    { icon: '❌', value: stats.expired, label: '已过期', cls: 'expired' },
    { icon: '📉', value: stats.lowStock, label: '库存不足', cls: 'low' }
  ];

  const statGrid = el('div', { className: 'stat-grid' });
  statItems.forEach(s => {
    statGrid.appendChild(
      el('div', { className: 'stat-card', onClick: () => navigate(`/list?status=${s.cls === 'expired' ? 'expired' : s.cls === 'expiring' ? 'warning' : s.cls === 'low' ? 'low-stock' : ''}`) },
        el('div', { className: `stat-card__icon stat-card__icon--${s.cls}` }, s.icon),
        el('div', {},
          el('div', { className: 'stat-card__value' }, String(s.value)),
          el('div', { className: 'stat-card__label' }, s.label)
        )
      )
    );
  });
  container.appendChild(statGrid);

  // 临期药品列表
  if (expiring.length > 0) {
    container.appendChild(
      el('div', { className: 'section-title' },
        el('span', { className: 'section-title__icon' }, '⚠️'),
        '即将过期 (' + expiring.length + ')'
      )
    );
    expiring.forEach(m => container.appendChild(createMedicineCard(m)));
  }

  // 搜索结果区域
  const resultsDiv = el('div', { className: 'js-medicine-results' });
  container.appendChild(resultsDiv);

  // 最近用药记录
  if (recentRecords.length > 0) {
    container.appendChild(
      el('div', { className: 'section-title u-mt-lg' },
        el('span', { className: 'section-title__icon' }, '📋'),
        '最近用药'
      )
    );
    recentRecords.forEach(r => {
      const time = new Date(r.takenAt);
      const timeStr = isToday(time) ? formatTime(time) : formatDateShort(time);
      container.appendChild(
        el('div', { className: 'record-item' },
          el('div', { className: 'record-item__time' }, timeStr),
          el('div', { className: 'record-item__person' }, r.takenBy),
          el('div', { className: 'record-item__info' },
            el('div', { className: 'record-item__med-name' }, r.medicineName),
            el('div', { className: 'record-item__detail' }, r.dosage + (r.notes ? ' · ' + r.notes : ''))
          )
        )
      );
    });
  }

  // 空状态
  if (stats.total === 0) {
    container.appendChild(
      el('div', { className: 'empty-state' },
        el('div', { className: 'empty-state__icon' }, '🏠'),
        el('div', { className: 'empty-state__text' }, '药箱还是空的呢~'),
        el('button', {
          className: 'btn btn--primary btn--lg',
          onClick: () => navigate('/add')
        }, '➕ 添加第一种药品')
      )
    );
  }

  return { element: container };
}

function renderMedicineList(container, medicines, title) {
  container.innerHTML = '';
  if (!medicines || medicines.length === 0) {
    if (title === '搜索结果') return; // 搜索无结果时不显示空状态
    container.appendChild(
      el('div', { className: 'empty-state' },
        el('div', { className: 'empty-state__icon' }, '🔍'),
        el('div', { className: 'empty-state__text' }, '没有找到匹配的药品')
      )
    );
    return;
  }
  if (title) {
    container.appendChild(
      el('div', { className: 'section-title u-mt-md' }, title + ' (' + medicines.length + ')')
    );
  }
  medicines.forEach(m => container.appendChild(createMedicineCard(m)));
}

// ============================================================
//  页面：药品列表
// ============================================================

function renderListPage(params) {
  const container = el('div', {});
  let activeCategory = params.category || '全部';
  let activeStatus = params.status || '全部';
  let searchQuery = params.q || '';

  // 搜索栏
  const searchInput = el('input', {
    className: 'search-bar__input',
    type: 'search',
    placeholder: '搜索药品名称...',
    value: searchQuery,
    onInput: (e) => {
      searchQuery = e.target.value.trim();
      refreshList();
    }
  });
  container.appendChild(
    el('div', { className: 'search-bar' },
      el('span', { className: 'search-bar__icon' }, '🔍'),
      searchInput
    )
  );

  // 分类筛选标签
  const catScroll = el('div', { className: 'filter-scroll' });
  const allCats = ['全部', ...getCategoryKeys()];
  allCats.forEach(cat => {
    const label = cat === '全部' ? '🏠 全部' : getCategoryIcon(cat) + ' ' + cat;
    const chip = el('button', {
      className: `filter-chip ${activeCategory === cat ? 'filter-chip--active' : ''}`,
      onClick: () => {
        activeCategory = cat;
        catScroll.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('filter-chip--active'));
        chip.classList.add('filter-chip--active');
        refreshList();
      }
    }, label);
    catScroll.appendChild(chip);
  });
  container.appendChild(catScroll);

  // 状态筛选
  const statusBar = el('div', { className: 'filter-status' });
  const statuses = [
    { key: '全部', label: '📋 全部' },
    { key: 'safe', label: '🟢 正常' },
    { key: 'warning', label: '🟠 临期' },
    { key: 'danger', label: '🔴 即将过期' },
    { key: 'expired', label: '❌ 已过期' },
    { key: 'low-stock', label: '📉 低库存' }
  ];
  statuses.forEach(s => {
    const chip = el('button', {
      className: `filter-status__chip ${activeStatus === s.key ? 'filter-status__chip--active' : ''}`,
      onClick: () => {
        activeStatus = s.key;
        statusBar.querySelectorAll('.filter-status__chip').forEach(c => c.classList.remove('filter-status__chip--active'));
        chip.classList.add('filter-status__chip--active');
        refreshList();
      }
    }, s.label);
    statusBar.appendChild(chip);
  });
  container.appendChild(statusBar);

  // 药品列表容器
  const listContainer = el('div', { className: 'js-list-container' });
  container.appendChild(listContainer);

  function refreshList() {
    let meds = getMedicines();

    // 分类筛选
    if (activeCategory && activeCategory !== '全部') {
      meds = meds.filter(m => m.category === activeCategory);
    }

    // 状态筛选
    if (activeStatus && activeStatus !== '全部') {
      meds = meds.filter(m => getMedicineStatus(m) === activeStatus);
    }

    // 搜索
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      meds = meds.filter(m =>
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    }

    // 排序：按有效期升序（快过期的在前）
    meds.sort((a, b) => getDaysUntilExpiry(a) - getDaysUntilExpiry(b));

    listContainer.innerHTML = '';
    if (meds.length === 0) {
      listContainer.appendChild(
        el('div', { className: 'empty-state' },
          el('div', { className: 'empty-state__icon' }, '💊'),
          el('div', { className: 'empty-state__text' }, '这个分类下还没有药品~'),
          el('button', {
            className: 'btn btn--primary',
            onClick: () => navigate('/add')
          }, '➕ 添加药品')
        )
      );
    } else {
      meds.forEach(m => listContainer.appendChild(createMedicineCard(m)));
    }
  }

  refreshList();

  return { element: container };
}

// ============================================================
//  页面：添加/编辑药品表单
// ============================================================

function renderFormPage(editId, params = {}) {
  const isEdit = !!editId;
  const medicine = isEdit ? getMedicineById(editId) : null;
  if (isEdit && !medicine) {
    navigate('/list');
    return { element: el('div', {}, '药品不存在') };
  }

  // 从条码预填
  const barcode = params.barcode || '';
  let barcodeInfo = null;
  if (barcode && !isEdit) {
    barcodeInfo = lookupBarcode(barcode);
  }

  const container = el('div', {});

  // 扫码预填提示
  if (barcode && !isEdit) {
    if (barcodeInfo && barcodeInfo.name) {
      container.appendChild(
        el('div', { className: 'scan-entry-card', style: 'background: #E8F5E9; border-color: #81C784;' },
          el('div', { className: 'scan-entry-card__icon' }, '✅'),
          el('div', {},
            el('div', { className: 'scan-entry-card__text', style: 'color: #2E7D32;' }, '条码识别成功'),
            el('div', { className: 'scan-entry-card__hint' }, '条码 ' + barcode + ' → ' + barcodeInfo.name)
          )
        )
      );
    } else {
      container.appendChild(
        el('div', { className: 'scan-entry-card' },
          el('div', { className: 'scan-entry-card__icon' }, '📷'),
          el('div', {},
            el('div', { className: 'scan-entry-card__text' }, '已扫描条码：' + barcode),
            el('div', { className: 'scan-entry-card__hint' }, '请在下方手动填写药品信息，条码号已自动填入批号')
          )
        )
      );
    }
  }

  // 名称
  const nameDefault = medicine ? medicine.name : (barcodeInfo && barcodeInfo.name ? barcodeInfo.name : '');
  const nameInput = el('input', {
    className: 'form-input', type: 'text',
    placeholder: '例如：阿莫西林胶囊',
    value: nameDefault
  });

  // 分类
  const categorySelect = el('select', { className: 'form-select' });
  getCategoryKeys().forEach(cat => {
    const opt = el('option', { value: cat }, getCategoryIcon(cat) + ' ' + cat);
    if (medicine && medicine.category === cat) opt.selected = true;
    if (!medicine && barcodeInfo && barcodeInfo.category === cat) opt.selected = true;
    categorySelect.appendChild(opt);
  });

  // 规格 + 数量 + 单位
  const specInput = el('input', {
    className: 'form-input', type: 'text',
    placeholder: '如 0.25g×24粒',
    value: medicine ? (medicine.specification || '') : ''
  });
  const qtyInput = el('input', {
    className: 'form-input', type: 'number', min: '0',
    value: medicine ? medicine.quantity : '1'
  });
  const unitSelect = el('select', { className: 'form-select' });
  UNITS.forEach(u => {
    const opt = el('option', { value: u }, u);
    if (medicine && medicine.unit === u) opt.selected = true;
    unitSelect.appendChild(opt);
  });

  // 有效期
  const expiryInput = el('input', {
    className: 'form-input', type: 'date',
    value: medicine ? medicine.expiryDate : ''
  });

  // 批号
  const batchDefault = medicine ? (medicine.batch || '') : (barcodeInfo && barcodeInfo.barcode ? barcodeInfo.barcode : (barcode || ''));
  const batchInput = el('input', {
    className: 'form-input', type: 'text',
    placeholder: '药品包装上的批号',
    value: batchDefault
  });

  // 存放位置
  const locationInput = el('input', {
    className: 'form-input', type: 'text',
    placeholder: '如：客厅药箱、卧室床头柜',
    value: medicine ? (medicine.location || '') : ''
  });

  // 补货阈值
  const minStockInput = el('input', {
    className: 'form-input', type: 'number', min: '0',
    value: medicine ? (medicine.minStock || 1) : '1'
  });

  // 备注
  const notesInput = el('textarea', {
    className: 'form-textarea',
    placeholder: '用法用量、注意事项等...',
    rows: '3'
  });
  if (medicine && medicine.notes) notesInput.value = medicine.notes;

  // 开封设置（可折叠）
  const collapseOpen = medicine && medicine.openedDate;
  const collapseDiv = el('div', { className: `form-collapse ${collapseOpen ? 'form-collapse--open' : ''}` });
  const collapseBody = el('div', { className: 'form-collapse__body' });
  const openedDateInput = el('input', {
    className: 'form-input', type: 'date',
    value: medicine ? (medicine.openedDate || '') : ''
  });
  const openedDaysInput = el('input', {
    className: 'form-input', type: 'number', min: '1',
    placeholder: '如 30 表示开封后30天内有效',
    value: medicine ? (medicine.openedExpiryDays || '') : ''
  });

  collapseBody.appendChild(
    el('div', { className: 'form-group' },
      el('label', { className: 'form-label' }, '开封日期'),
      openedDateInput
    )
  );
  collapseBody.appendChild(
    el('div', { className: 'form-group' },
      el('label', { className: 'form-label' }, '开封后有效天数'),
      openedDaysInput,
      el('div', { className: 'form-hint' }, '💡 眼药水通常30天，糖浆3个月，具体请查看药品说明书')
    )
  );

  collapseDiv.innerHTML = '';
  collapseDiv.appendChild(
    el('div', {
      className: 'form-collapse__header',
      onClick: () => collapseDiv.classList.toggle('form-collapse--open')
    },
      '🔓 开封后效期设置（可选）',
      el('span', { className: 'form-collapse__arrow' }, '▼')
    )
  );
  collapseDiv.appendChild(collapseBody);

  // 构建表单
  const formGroups = [
    { label: '药品名称', required: true, element: nameInput },
    { label: '分类', required: true, element: categorySelect },
    { label: '规格', required: false, element: specInput, hint: '如 0.25g×24粒、100ml/瓶' },
    { label: '数量 + 单位', required: true, element: el('div', { className: 'form-row' },
      qtyInput,
      unitSelect
    ) },
    { label: '有效期至', required: true, element: expiryInput },
    { label: '批号', required: false, element: batchInput },
    { label: '存放位置', required: false, element: locationInput },
    { label: '补货阈值', required: false, element: minStockInput, hint: '库存低于此数量时提醒补货' },
    { label: '备注', required: false, element: notesInput }
  ];

  formGroups.forEach(g => {
    const groupDiv = el('div', { className: 'form-group' });
    const label = el('label', {
      className: `form-label ${g.required ? 'form-label__required' : ''}`
    }, g.label);
    groupDiv.appendChild(label);
    groupDiv.appendChild(g.element);
    if (g.hint) {
      groupDiv.appendChild(el('div', { className: 'form-hint' }, g.hint));
    }
    container.appendChild(groupDiv);
  });

  // 错误提示区域
  const errorDiv = el('div', { className: 'u-hidden' });
  container.appendChild(errorDiv);

  // 开封设置
  container.appendChild(collapseDiv);

  // 按钮
  container.appendChild(
    el('div', { className: 'detail-actions' },
      el('button', {
        className: 'btn btn--ghost',
        onClick: () => history.back()
      }, '取消'),
      el('button', {
        className: 'btn btn--primary',
        onClick: () => {
          const errors = [];
          const name = nameInput.value.trim();
          const category = categorySelect.value;
          const quantity = parseInt(qtyInput.value);
          const expiryDate = expiryInput.value;

          if (!name) errors.push('请输入药品名称');
          if (!category) errors.push('请选择分类');
          if (isNaN(quantity) || quantity < 0) errors.push('请输入有效的数量');
          if (!expiryDate) errors.push('请选择有效期');

          if (errors.length > 0) {
            errorDiv.className = 'form-error';
            errorDiv.innerHTML = errors.map(e => '⚠️ ' + e).join('<br>');
            errorDiv.scrollIntoView({ behavior: 'smooth' });
            return;
          }

          const data = {
            name, category,
            specification: specInput.value.trim(),
            quantity,
            unit: unitSelect.value,
            expiryDate,
            openedDate: openedDateInput.value || null,
            openedExpiryDays: openedDaysInput.value ? parseInt(openedDaysInput.value) : null,
            batch: batchInput.value.trim(),
            location: locationInput.value.trim(),
            minStock: parseInt(minStockInput.value) || 1,
            notes: notesInput.value.trim()
          };

          if (isEdit) {
            updateMedicine(editId, data);
            showToast('✅ 药品已更新', 'success');
            navigate(`/detail/${editId}`);
          } else {
            const newMed = addMedicine(data);
            showToast('🎉 药品已添加', 'success');
            navigate(`/detail/${newMed.id}`);
          }
        }
      }, isEdit ? '💾 保存修改' : '✨ 添加药品')
    )
  );

  return { element: container };
}

// ============================================================
//  页面：药品详情
// ============================================================

function renderDetailPage(id) {
  const medicine = getMedicineById(id);
  if (!medicine) {
    navigate('/list');
    return { element: el('div', {}, '药品不存在') };
  }

  const status = getMedicineStatus(medicine);
  const statusClass = getStatusClass(status);
  const days = getDaysUntilExpiry(medicine);
  const icon = getCategoryIcon(medicine.category);
  const container = el('div', {});

  // 头部
  let expiryBadgeText;
  if (status === 'expired') expiryBadgeText = '❌ 已过期 ' + Math.abs(days) + ' 天';
  else if (status === 'out') expiryBadgeText = '⬜ 已用完';
  else if (status === 'danger') expiryBadgeText = '🔴 还剩 ' + days + ' 天过期！';
  else if (status === 'warning') expiryBadgeText = '🟠 还剩 ' + days + ' 天过期';
  else if (status === 'low-stock') expiryBadgeText = '📉 库存不足';
  else expiryBadgeText = '🟢 有效期至 ' + getFormattedExpiryDate(medicine);

  if (medicine.openedDate && medicine.openedExpiryDays) {
    expiryBadgeText += ' (已开封)';
  }

  container.appendChild(
    el('div', { className: 'detail-header' },
      el('div', { className: 'detail-header__icon' }, icon),
      el('div', { className: 'detail-header__name' }, medicine.name),
      el('div', { className: 'detail-header__category' }, medicine.category),
      el('div', { className: `detail-header__expiry-badge detail-header__expiry-badge--${statusClass}` }, expiryBadgeText)
    )
  );

  // 详细信息
  const rows = [];

  if (medicine.specification) rows.push({ label: '规格', value: medicine.specification });
  rows.push({ label: '库存数量', value: medicine.quantity + ' ' + medicine.unit });
  rows.push({ label: '有效期至', value: medicine.expiryDate });
  if (medicine.openedDate) {
    rows.push({ label: '开封日期', value: medicine.openedDate });
    rows.push({ label: '开封后有效', value: medicine.openedExpiryDays + ' 天' });
    rows.push({ label: '实际有效期至', value: getFormattedExpiryDate(medicine) });
  }
  if (medicine.batch) rows.push({ label: '批号', value: medicine.batch });
  if (medicine.location) rows.push({ label: '存放位置', value: '📍 ' + medicine.location });
  rows.push({ label: '补货阈值', value: '低于 ' + medicine.minStock + ' ' + medicine.unit + ' 时提醒' });
  if (medicine.notes) rows.push({ label: '备注', value: medicine.notes });

  const section = el('div', { className: 'detail-section' });
  section.appendChild(el('div', { className: 'detail-section__title' }, '📋 药品信息'));
  rows.forEach(r => {
    section.appendChild(
      el('div', { className: 'detail-row' },
        el('span', { className: 'detail-row__label' }, r.label),
        el('span', { className: 'detail-row__value' }, r.value)
      )
    );
  });
  container.appendChild(section);

  // 操作按钮
  container.appendChild(
    el('div', { className: 'detail-actions' },
      el('button', {
        className: 'btn btn--primary',
        onClick: () => navigate(`/edit/${medicine.id}`)
      }, '✏️ 编辑'),
      el('button', {
        className: 'btn btn--outline',
        onClick: () => showRecordModal(medicine)
      }, '📋 记录用药'),
      el('button', {
        className: 'btn btn--danger',
        onClick: () => {
          showConfirm(
            '删除药品',
            `确定要删除「${medicine.name}」吗？\n相关的用药记录也会一并删除。`,
            '🗑️',
            () => {
              deleteMedicine(medicine.id);
              showToast('已删除', 'success');
              navigate('/list');
            }
          );
        }
      }, '🗑️ 删除')
    )
  );

  // 用药历史
  const records = getRecordsByMedicine(medicine.id);
  if (records.length > 0) {
    const recordSection = el('div', { className: 'detail-section u-mt-md' });
    recordSection.appendChild(el('div', { className: 'detail-section__title' }, '📋 用药历史 (' + records.length + ')'));
    records.forEach(r => {
      const time = new Date(r.takenAt);
      recordSection.appendChild(
        el('div', { className: 'record-item' },
          el('div', { className: 'record-item__time' }, formatDateShort(time)),
          el('div', { className: 'record-item__person' }, r.takenBy),
          el('div', { className: 'record-item__info' },
            el('div', { className: 'record-item__med-name' }, r.dosage),
            el('div', { className: 'record-item__detail' }, r.notes || '')
          )
        )
      );
    });
    container.appendChild(recordSection);
  }

  return { element: container };
}

// ============================================================
//  记录用药弹窗
// ============================================================

function showRecordModal(medicine) {
  const members = getSettings().familyMembers;

  showModal('📋 记录用药', (sheet, close) => {
    const personSelect = el('select', { className: 'form-select' });
    members.forEach(m => {
      personSelect.appendChild(el('option', { value: m }, m));
    });

    const dosageInput = el('input', {
      className: 'form-input', type: 'text',
      placeholder: '如 1粒、10ml',
      value: '1粒'
    });

    const notesInput = el('input', {
      className: 'form-input', type: 'text',
      placeholder: '如 饭后服用（可选）'
    });

    sheet.appendChild(
      el('div', { className: 'quick-record' },
        el('div', { className: 'form-group' },
          el('label', { className: 'form-label' }, '药品'),
          el('div', { className: 'u-text-bold u-text-lg' }, medicine.name)
        ),
        el('div', { className: 'form-group' },
          el('label', { className: 'form-label' }, '用药人'),
          personSelect
        ),
        el('div', { className: 'form-group' },
          el('label', { className: 'form-label' }, '用量'),
          dosageInput
        ),
        el('div', { className: 'form-group' },
          el('label', { className: 'form-label' }, '备注（可选）'),
          notesInput
        ),
        el('div', { className: 'modal-sheet__actions' },
          el('button', { className: 'btn btn--ghost', onClick: close }, '取消'),
          el('button', {
            className: 'btn btn--primary btn--block',
            onClick: () => {
              addRecord({
                medicineId: medicine.id,
                medicineName: medicine.name,
                takenBy: personSelect.value,
                dosage: dosageInput.value.trim() || '1次',
                takenAt: new Date().toISOString(),
                notes: notesInput.value.trim()
              });
              showToast('✅ 用药记录已保存', 'success');
              close();
              // 刷新详情页
              setTimeout(() => renderPage(), 300);
            }
          }, '✅ 确认用药')
        )
      )
    );
  });
}

// ============================================================
//  页面：用药记录列表
// ============================================================

function renderRecordsPage(params) {
  const container = el('div', {});
  let records = getRecords();

  // 搜索
  const searchInput = el('input', {
    className: 'search-bar__input',
    type: 'search',
    placeholder: '搜索用药记录...',
    onInput: (e) => {
      const q = e.target.value.trim().toLowerCase();
      const filtered = q ? records.filter(r =>
        r.medicineName.toLowerCase().includes(q) ||
        r.takenBy.toLowerCase().includes(q)
      ) : records;
      renderRecordList(listContainer, filtered);
    }
  });
  container.appendChild(
    el('div', { className: 'search-bar' },
      el('span', { className: 'search-bar__icon' }, '🔍'),
      searchInput
    )
  );

  const listContainer = el('div', {});
  container.appendChild(listContainer);

  function renderRecordList(container, records) {
    container.innerHTML = '';

    if (records.length === 0) {
      container.appendChild(
        el('div', { className: 'empty-state' },
          el('div', { className: 'empty-state__icon' }, '📋'),
          el('div', { className: 'empty-state__text' }, '还没有用药记录~'),
          el('div', { className: 'u-text-hint u-text-sm' }, '在药品详情页点击「记录用药」即可添加')
        )
      );
      return;
    }

    // 按日期分组
    const groups = {};
    records.forEach(r => {
      const d = new Date(r.takenAt);
      const key = formatDate(d);
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    });

    Object.entries(groups).forEach(([date, items]) => {
      const group = el('div', { className: 'record-group' });
      group.appendChild(el('div', { className: 'record-group__date' }, '📅 ' + date));

      items.forEach(r => {
        const time = new Date(r.takenAt);
        group.appendChild(
          el('div', { className: 'record-item' },
            el('div', { className: 'record-item__time' }, formatTime(time)),
            el('div', { className: 'record-item__person' }, r.takenBy),
            el('div', { className: 'record-item__info' },
              el('div', { className: 'record-item__med-name' }, r.medicineName),
              el('div', { className: 'record-item__detail' }, r.dosage + (r.notes ? ' · ' + r.notes : ''))
            ),
            el('button', {
              className: 'btn btn--sm btn--ghost',
              style: 'color: var(--color-text-hint)',
              onClick: () => {
                showConfirm('删除记录', '确定要删除这条用药记录吗？', '🗑️', () => {
                  deleteRecord(r.id);
                  records = getRecords();
                  renderRecordList(listContainer, records);
                  showToast('已删除', 'success');
                });
              }
            }, '🗑')
          )
        );
      });

      container.appendChild(group);
    });
  }

  renderRecordList(listContainer, records);

  return { element: container };
}

// ============================================================
//  页面：设置
// ============================================================

function renderSettingsPage() {
  const container = el('div', {});
  const settings = getSettings();

  // ---------- 数据管理 ----------
  const dataSection = el('div', { className: 'settings-section' });
  dataSection.appendChild(el('div', { className: 'settings-section__title' }, '💾 数据管理'));

  // 导出数据
  const exportItem = el('div', {
    className: 'settings-item',
    onClick: () => {
      const data = exportAllData();
      downloadBackup();
      showToast('📤 数据已导出！请保存好文件', 'success');
    }
  },
    el('div', {},
      el('div', { className: 'settings-item__label' }, '📤 导出数据'),
      el('div', { className: 'settings-item__desc' }, '备份全部药品、用药记录和设置到 JSON 文件')
    ),
    el('div', { className: 'settings-item__value' }, '⬇️')
  );
  dataSection.appendChild(exportItem);

  // 导入数据
  const fileInput = el('input', {
    type: 'file', accept: '.json',
    className: 'u-hidden',
    onChange: (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          const validation = validateImportData(data);
          if (!validation.valid) {
            showToast('❌ ' + validation.error, 'error');
            return;
          }
          const preview = getImportPreview(data);
          showConfirm(
            '📥 确认导入数据',
            `即将导入：\n💰 药品 ${preview.medicineCount} 条\n📋 用药记录 ${preview.recordCount} 条\n📅 导出时间：${preview.exportedAt}\n\n⚠️ 当前数据将被覆盖！`,
            '📦',
            () => {
              const result = importData(data);
              showToast(`✅ 导入成功！药品 ${result.medicineCount} 条，记录 ${result.recordCount} 条`, 'success');
              setTimeout(() => renderPage(), 500);
            }
          );
        } catch (err) {
          showToast('❌ 文件格式错误，无法解析', 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    }
  });
  const importItem = el('div', {
    className: 'settings-item',
    onClick: () => fileInput.click()
  },
    el('div', {},
      el('div', { className: 'settings-item__label' }, '📥 导入数据'),
      el('div', { className: 'settings-item__desc' }, '从之前导出的 JSON 文件恢复数据（会覆盖当前数据）')
    ),
    el('div', { className: 'settings-item__value' }, '⬆️')
  );
  dataSection.appendChild(importItem);
  dataSection.appendChild(fileInput);

  // 清除数据
  const clearItem = el('div', {
    className: 'settings-item',
    style: 'color: var(--color-danger)',
    onClick: () => {
      showConfirm(
        '⚠️ 清除全部数据',
        '确定要删除所有药品和用药记录吗？\n此操作不可恢复！\n\n💡 建议先导出备份。',
        '🗑️',
        () => {
          clearAllData();
          showToast('已清除全部数据', 'success');
          setTimeout(() => navigate('/'), 300);
        }
      );
    }
  },
    el('div', {},
      el('div', { className: 'settings-item__label' }, '🗑️ 清除全部数据'),
      el('div', { className: 'settings-item__desc' }, '删除所有药品和用药记录（不可恢复）')
    ),
    el('div', {})
  );
  dataSection.appendChild(clearItem);

  container.appendChild(dataSection);

  // ---------- 提醒设置 ----------
  const reminderSection = el('div', { className: 'settings-section' });
  reminderSection.appendChild(el('div', { className: 'settings-section__title' }, '🔔 提醒设置'));

  // 通知开关
  const notifToggle = el('button', {
    className: `toggle ${settings.enableNotifications ? 'toggle--on' : ''}`,
    onClick: () => {
      const enabled = !notifToggle.classList.contains('toggle--on');
      notifToggle.classList.toggle('toggle--on');
      settings.enableNotifications = enabled;
      saveSettings(settings);
    }
  });
  reminderSection.appendChild(
    el('div', { className: 'settings-item' },
      el('div', {},
        el('div', { className: 'settings-item__label' }, '🔔 效期提醒'),
        el('div', { className: 'settings-item__desc' }, '打开页面时自动检查效期并提醒')
      ),
      notifToggle
    )
  );

  container.appendChild(reminderSection);

  // ---------- 家庭成员 ----------
  const familySection = el('div', { className: 'settings-section' });
  familySection.appendChild(el('div', { className: 'settings-section__title' }, '👨‍👩‍👧 家庭成员'));

  function renderFamilyTags() {
    const tagsDiv = familySection.querySelector('.js-family-tags');
    if (!tagsDiv) return;
    tagsDiv.innerHTML = '';
    const members = getSettings().familyMembers;
    members.forEach(m => {
      tagsDiv.appendChild(
        el('span', { className: 'tag-item' },
          m,
          el('button', {
            className: 'tag-item__remove',
            onClick: () => {
              const s = getSettings();
              s.familyMembers = s.familyMembers.filter(x => x !== m);
              saveSettings(s);
              renderFamilyTags();
            }
          }, '×')
        )
      );
    });
  }

  const tagsDiv = el('div', { className: 'js-family-tags tag-list u-mb-sm' });
  const addMemberInput = el('input', {
    className: 'form-input', type: 'text',
    placeholder: '输入新成员名字后按回车添加'
  });
  addMemberInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && addMemberInput.value.trim()) {
      const s = getSettings();
      if (!s.familyMembers.includes(addMemberInput.value.trim())) {
        s.familyMembers.push(addMemberInput.value.trim());
        saveSettings(s);
        renderFamilyTags();
        addMemberInput.value = '';
        showToast('✅ 已添加', 'success');
      }
    }
  });

  const familyInner = el('div', { style: 'padding: var(--space-md)' });
  familyInner.appendChild(tagsDiv);
  familyInner.appendChild(addMemberInput);
  familyInner.appendChild(el('div', { className: 'u-text-hint u-text-sm u-mt-sm' }, '💡 添加家庭成员后，用药时可选择是谁服用了药品'));
  familySection.appendChild(familyInner);
  container.appendChild(familySection);

  // 渲染标签
  setTimeout(renderFamilyTags, 50);

  // ---------- 关于 ----------
  const aboutSection = el('div', { className: 'settings-section' });
  aboutSection.appendChild(el('div', { className: 'settings-section__title' }, 'ℹ️ 关于'));
  aboutSection.appendChild(
    el('div', { className: 'settings-item', style: 'cursor: default' },
      el('div', {},
        el('div', { className: 'settings-item__label' }, '🌸 家庭小药箱'),
        el('div', { className: 'settings-item__desc' }, 'v1.0.0 · 纯前端 PWA · 数据全部本地存储')
      )
    )
  );
  aboutSection.appendChild(
    el('div', { className: 'settings-item', style: 'cursor: default' },
      el('div', {},
        el('div', { className: 'settings-item__label' }, '💾 存储用量'),
        el('div', { className: 'settings-item__desc' }, `药品 ${getMedicines().length} 条 · 记录 ${getRecords().length} 条 · 约 ${Math.round(JSON.stringify(exportAllData()).length / 1024)}KB`)
      )
    )
  );
  container.appendChild(aboutSection);

  return { element: container };
}

// ============================================================
//  日期工具
// ============================================================

function formatDate(date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatDateShort(date) {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

function formatTime(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function isToday(date) {
  const today = new Date();
  return date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
}

// ============================================================
//  扫码器
// ============================================================

let html5QrCode = null;
let scannerActive = false;
let scanCallback = null;

/**
 * 打开扫码器
 * @param {function} onResult - 扫码成功回调 (barcode) => void
 */
function openScanner(onResult) {
  scanCallback = onResult;
  const modal = $('#scanner-modal');
  const reader = $('#scanner-reader');

  if (!modal || !reader) {
    showToast('❌ 扫码器不可用', 'error');
    return;
  }

  // 检查 html5-qrcode 库是否加载
  if (typeof Html5Qrcode === 'undefined') {
    showToast('❌ 扫码库加载失败，请刷新页面', 'error');
    return;
  }

  modal.classList.remove('u-hidden');
  scannerActive = true;

  // 初始化扫码器
  if (!html5QrCode) {
    html5QrCode = new Html5Qrcode('scanner-reader');
  }

  const config = {
    fps: 10,
    qrbox: { width: 250, height: 150 },
    aspectRatio: 1.5,
    formatsToSupport: [
      Html5QrcodeSupportedFormats.EAN_13,
      Html5QrcodeSupportedFormats.EAN_8,
      Html5QrcodeSupportedFormats.UPC_A,
      Html5QrcodeSupportedFormats.UPC_E,
      Html5QrcodeSupportedFormats.CODE_128,
      Html5QrcodeSupportedFormats.CODE_39,
      Html5QrcodeSupportedFormats.QR_CODE
    ]
  };

  html5QrCode.start(
    { facingMode: 'environment' },
    config,
    (decodedText) => {
      // 扫码成功
      if (!scannerActive) return;
      stopScanner();
      if (scanCallback) {
        const barcode = decodedText.trim();
        scanCallback(barcode);
        scanCallback = null;
      }
    },
    (errorMessage) => {
      // 扫描中（每帧都会调用，忽略）
    }
  ).catch(err => {
    console.error('扫码器启动失败:', err);
    showToast('❌ 无法打开摄像头，请检查权限', 'error');
    closeScanner();
  });
}

/**
 * 关闭扫码器
 */
function closeScanner() {
  scannerActive = false;
  const modal = $('#scanner-modal');
  if (modal) modal.classList.add('u-hidden');
  stopScanner();
}

function stopScanner() {
  if (html5QrCode && html5QrCode.isScanning) {
    html5QrCode.stop().catch(e => console.log('停止扫码:', e));
  }
}

/**
 * 处理扫码结果
 */
async function handleScanResult(barcode) {
  showToast('🔍 正在查询药品信息...', 'success');

  // 查询条码信息
  const info = await smartLookupBarcode(barcode);

  if (info && info.name) {
    // 找到了！自动跳转到添加页并预填
    showToast('✅ 识别成功：' + info.name, 'success');
    navigate('/add?barcode=' + encodeURIComponent(barcode));
  } else {
    // 没找到，让用户手动输入
    showToast('📝 请手动填写药品信息', 'success');
    navigate('/add?barcode=' + encodeURIComponent(barcode));
  }
}

/**
 * 显示手动输入条码弹窗
 */
function showManualBarcodeDialog() {
  const overlay = el('div', { className: 'barcode-manual-dialog' });
  const input = el('input', {
    className: 'barcode-manual-dialog__input',
    type: 'text',
    inputMode: 'numeric',
    placeholder: '输入条形码数字',
    maxLength: '20'
  });

  const box = el('div', { className: 'barcode-manual-dialog__box' },
    el('div', { className: 'barcode-manual-dialog__title' }, '📷 手动输入条形码'),
    el('div', { className: 'u-text-hint u-text-sm' }, '药品包装上的条形码数字（通常13位）'),
    input,
    el('div', { className: 'barcode-manual-dialog__actions' },
      el('button', {
        className: 'btn btn--ghost',
        onClick: () => overlay.remove()
      }, '取消'),
      el('button', {
        className: 'btn btn--primary',
        onClick: () => {
          const code = input.value.trim();
          if (!code) {
            showToast('请输入条形码号', 'error');
            return;
          }
          overlay.remove();
          closeScanner();
          handleScanResult(code);
        }
      }, '🔍 查询')
    )
  );

  overlay.appendChild(box);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);

  // 自动聚焦
  setTimeout(() => input.focus(), 300);
}

/**
 * 创建扫码入口按钮（用于仪表盘和添加页）
 */
function createScanEntry(onClick) {
  return el('div', {
    className: 'scan-entry-card',
    onClick: onClick
  },
    el('div', { className: 'scan-entry-card__icon' }, '📷'),
    el('div', {},
      el('div', { className: 'scan-entry-card__text' }, '扫码录入药品'),
      el('div', { className: 'scan-entry-card__hint' }, '扫描药品包装上的条形码，自动识别药品信息')
    )
  );
}

// ============================================================
//  初始化
// ============================================================

function initApp() {
  // 监听 hash 变化
  window.addEventListener('hashchange', renderPage);

  // 底部导航点击
  $$('.bottom-nav__item').forEach(item => {
    item.addEventListener('click', () => {
      const nav = item.dataset.nav;
      const routes = {
        'dashboard': '/',
        'list': '/list',
        'add': '/add',
        'records': '/records',
        'settings': '/settings'
      };
      if (routes[nav]) navigate(routes[nav]);
    });
  });

  // 返回按钮
  $('#btn-back').addEventListener('click', () => history.back());

  // 扫码弹窗关闭按钮
  $('#btn-scanner-close').addEventListener('click', closeScanner);

  // 手动输入条码按钮
  $('#btn-scanner-manual').addEventListener('click', () => {
    showManualBarcodeDialog();
  });

  // 扫码 FAB 按钮（全局）
  const scanFab = el('button', {
    className: 'scan-fab',
    id: 'scan-fab',
    title: '扫码录入药品',
    onClick: () => openScanner(handleScanResult)
  }, '📷');
  document.body.appendChild(scanFab);

  // 初始渲染
  renderPage();
}
