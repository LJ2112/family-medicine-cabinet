/* ============================================================
   家庭小药箱 — 数据层
   localStorage CRUD · 效期计算 · 导入导出
   ============================================================ */

// -------- 常量 --------
const STORAGE_KEY = {
  medicines: 'mc_medicines',
  records: 'mc_records',
  settings: 'mc_settings',
  barcodeCache: 'mc_barcode_cache',
  version: 'mc_version'
};

const APP_VERSION = '1.0.0';

const CATEGORIES = [
  { key: '感冒发烧', icon: '🤒' },
  { key: '肠胃消化', icon: '🤢' },
  { key: '外用药品', icon: '🩹' },
  { key: '儿童用药', icon: '👶' },
  { key: '慢性病药', icon: '💊' },
  { key: '急救药品', icon: '🚑' },
  { key: '保健品', icon: '🌿' },
  { key: '其他', icon: '📦' }
];

const UNITS = ['盒', '瓶', '片', '粒', '袋', '支', '包', '板'];

// -------- localStorage 封装 --------
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.error('加载数据失败:', key, e);
    return fallback;
  }
}

function saveJSON(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (e) {
    console.error('保存数据失败:', key, e);
    if (e.name === 'QuotaExceededError') {
      alert('💔 存储空间不足！请清理浏览器数据后重试。');
    }
    return false;
  }
}

// -------- UUID 生成 --------
function generateId() {
  if (crypto && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxx-xxxx-xxxx-xxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16)
  );
}

// -------- 分类工具 --------
function getCategoryIcon(categoryKey) {
  const cat = CATEGORIES.find(c => c.key === categoryKey);
  return cat ? cat.icon : '📦';
}

function getCategoryKeys() {
  return CATEGORIES.map(c => c.key);
}

// ============================================================
//  药品 CRUD
// ============================================================

function getMedicines() {
  return loadJSON(STORAGE_KEY.medicines, []);
}

function saveMedicines(medicines) {
  return saveJSON(STORAGE_KEY.medicines, medicines);
}

function getMedicineById(id) {
  const medicines = getMedicines();
  return medicines.find(m => m.id === id) || null;
}

function addMedicine(data) {
  const medicines = getMedicines();
  const now = new Date().toISOString();
  const medicine = {
    id: generateId(),
    name: data.name.trim(),
    category: data.category,
    specification: (data.specification || '').trim(),
    quantity: parseInt(data.quantity) || 0,
    unit: data.unit || '盒',
    expiryDate: data.expiryDate,           // YYYY-MM-DD
    openedDate: data.openedDate || null,
    openedExpiryDays: data.openedExpiryDays ? parseInt(data.openedExpiryDays) : null,
    batch: (data.batch || '').trim(),
    location: (data.location || '').trim(),
    minStock: parseInt(data.minStock) || 1,
    notes: (data.notes || '').trim(),
    createdAt: now,
    updatedAt: now
  };
  medicines.unshift(medicine);
  saveMedicines(medicines);
  return medicine;
}

function updateMedicine(id, data) {
  const medicines = getMedicines();
  const index = medicines.findIndex(m => m.id === id);
  if (index === -1) return null;

  medicines[index] = {
    ...medicines[index],
    name: data.name.trim(),
    category: data.category,
    specification: (data.specification || '').trim(),
    quantity: parseInt(data.quantity) || 0,
    unit: data.unit || '盒',
    expiryDate: data.expiryDate,
    openedDate: data.openedDate || null,
    openedExpiryDays: data.openedExpiryDays ? parseInt(data.openedExpiryDays) : null,
    batch: (data.batch || '').trim(),
    location: (data.location || '').trim(),
    minStock: parseInt(data.minStock) || 1,
    notes: (data.notes || '').trim(),
    updatedAt: new Date().toISOString()
  };
  saveMedicines(medicines);
  return medicines[index];
}

function deleteMedicine(id) {
  const medicines = getMedicines();
  const filtered = medicines.filter(m => m.id !== id);
  saveMedicines(filtered);
  // 同时删除关联的用药记录
  const records = getRecords();
  const filteredRecords = records.filter(r => r.medicineId !== id);
  saveRecords(filteredRecords);
  return true;
}

// ============================================================
//  效期计算
// ============================================================

/**
 * 获取药品的实际有效截止日期
 * 考虑开封后效期：min(原始有效期, 开封日期 + 开封后有效天数)
 */
function getEffectiveExpiryDate(medicine) {
  const originalExpiry = new Date(medicine.expiryDate + 'T23:59:59');

  if (!medicine.openedDate || !medicine.openedExpiryDays) {
    return originalExpiry;
  }

  const openedDate = new Date(medicine.openedDate + 'T00:00:00');
  const openedExpiry = new Date(openedDate);
  openedExpiry.setDate(openedExpiry.getDate() + medicine.openedExpiryDays);

  // 取更早的那个
  return openedExpiry < originalExpiry ? openedExpiry : originalExpiry;
}

/**
 * 计算距有效截止日的剩余天数
 */
function getDaysUntilExpiry(medicine) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = getEffectiveExpiryDate(medicine);
  expiry.setHours(0, 0, 0, 0);
  const diff = expiry.getTime() - today.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/**
 * 获取药品状态
 * 返回: 'out' | 'expired' | 'danger' | 'warning' | 'low-stock' | 'safe'
 */
function getMedicineStatus(medicine) {
  if (medicine.quantity <= 0) return 'out';

  const days = getDaysUntilExpiry(medicine);

  if (days < 0) return 'expired';       // 已过期
  if (days <= 7) return 'danger';       // 7天内过期 - 紧急
  if (days <= 30) return 'warning';     // 30天内过期 - 提醒
  if (medicine.quantity <= medicine.minStock) return 'low-stock'; // 低库存

  return 'safe';
}

/**
 * 获取状态显示文本
 */
function getStatusLabel(status) {
  const map = {
    'out': '已用完',
    'expired': '已过期',
    'danger': '即将过期',
    'warning': '临期提醒',
    'low-stock': '库存不足',
    'safe': '正常'
  };
  return map[status] || '正常';
}

/**
 * 获取状态对应的 CSS 类名后缀
 */
function getStatusClass(status) {
  if (status === 'expired' || status === 'danger') return 'danger';
  if (status === 'warning') return 'warning';
  if (status === 'out') return 'out';
  return 'safe';
}

/**
 * 获取格式化后的有效截止日期
 */
function getFormattedExpiryDate(medicine) {
  const d = getEffectiveExpiryDate(medicine);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ============================================================
//  派生查询
// ============================================================

function getExpiringMedicines(daysThreshold = 30) {
  return getMedicines().filter(m => {
    const status = getMedicineStatus(m);
    return status === 'warning' || status === 'danger';
  });
}

function getExpiredMedicines() {
  return getMedicines().filter(m => getMedicineStatus(m) === 'expired');
}

function getLowStockMedicines() {
  return getMedicines().filter(m => getMedicineStatus(m) === 'low-stock');
}

function searchMedicines(query) {
  if (!query || !query.trim()) return getMedicines();
  const q = query.trim().toLowerCase();
  return getMedicines().filter(m =>
    m.name.toLowerCase().includes(q) ||
    m.category.toLowerCase().includes(q) ||
    (m.notes && m.notes.toLowerCase().includes(q)) ||
    (m.location && m.location.toLowerCase().includes(q))
  );
}

function filterMedicinesByCategory(category) {
  if (!category || category === '全部') return getMedicines();
  return getMedicines().filter(m => m.category === category);
}

function filterMedicinesByStatus(status) {
  if (!status || status === '全部') return getMedicines();
  return getMedicines().filter(m => getMedicineStatus(m) === status);
}

function getDashboardStats() {
  const medicines = getMedicines();
  const stats = {
    total: medicines.length,
    expiring: 0,   // danger + warning
    expired: 0,
    lowStock: 0
  };
  medicines.forEach(m => {
    const s = getMedicineStatus(m);
    if (s === 'danger' || s === 'warning') stats.expiring++;
    if (s === 'expired') stats.expired++;
    if (s === 'low-stock') stats.lowStock++;
  });
  return stats;
}

// ============================================================
//  用药记录 CRUD
// ============================================================

function getRecords() {
  return loadJSON(STORAGE_KEY.records, []);
}

function saveRecords(records) {
  return saveJSON(STORAGE_KEY.records, records);
}

function addRecord(data) {
  const records = getRecords();
  const medicine = getMedicineById(data.medicineId);
  const record = {
    id: generateId(),
    medicineId: data.medicineId,
    medicineName: medicine ? medicine.name : (data.medicineName || '未知药品'),
    takenBy: data.takenBy.trim(),
    dosage: data.dosage.trim(),
    takenAt: data.takenAt || new Date().toISOString(),
    notes: (data.notes || '').trim(),
    createdAt: new Date().toISOString()
  };
  records.unshift(record);
  saveRecords(records);

  // 自动减少药品库存
  if (medicine && medicine.quantity > 0) {
    updateMedicine(medicine.id, { ...medicine, quantity: medicine.quantity - 1 });
  }

  return record;
}

function deleteRecord(id) {
  const records = getRecords();
  saveRecords(records.filter(r => r.id !== id));
}

function getRecordsByMedicine(medicineId) {
  return getRecords().filter(r => r.medicineId === medicineId);
}

function getRecentRecords(limit = 5) {
  return getRecords().slice(0, limit);
}

// ============================================================
//  设置管理
// ============================================================

const DEFAULT_SETTINGS = {
  reminderDays: [7, 30],
  enableNotifications: true,
  defaultMinStock: 1,
  familyMembers: ['爸爸', '妈妈', '宝宝', '爷爷', '奶奶']
};

function getSettings() {
  return { ...DEFAULT_SETTINGS, ...loadJSON(STORAGE_KEY.settings, {}) };
}

function saveSettings(settings) {
  return saveJSON(STORAGE_KEY.settings, settings);
}

// ============================================================
//  数据导入导出
// ============================================================

/**
 * 导出全部数据为 JSON 对象
 */
function exportAllData() {
  return {
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    medicines: getMedicines(),
    records: getRecords(),
    settings: getSettings()
  };
}

/**
 * 导出为 JSON 字符串
 */
function exportToJSON() {
  return JSON.stringify(exportAllData(), null, 2);
}

/**
 * 触发浏览器下载 JSON 文件
 */
function downloadBackup() {
  const json = exportToJSON();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  a.href = url;
  a.download = `家庭小药箱_备份_${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

/**
 * 验证导入数据的格式
 */
function validateImportData(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, error: '文件格式不正确' };
  }
  if (!Array.isArray(data.medicines)) {
    return { valid: false, error: '缺少药品数据' };
  }
  if (!Array.isArray(data.records)) {
    return { valid: false, error: '缺少用药记录数据' };
  }
  return { valid: true };
}

/**
 * 获取导入数据的预览信息
 */
function getImportPreview(data) {
  if (!data || !Array.isArray(data.medicines)) return null;
  return {
    version: data.version || '未知',
    exportedAt: data.exportedAt || '未知',
    medicineCount: data.medicines.length,
    recordCount: (data.records || []).length,
    settingsIncluded: !!data.settings
  };
}

/**
 * 执行导入：用导入数据覆盖当前数据
 */
function importData(data) {
  if (!data.medicines || !Array.isArray(data.medicines)) return false;

  // 给导入数据重新分配时间戳
  const now = new Date().toISOString();
  const medicines = data.medicines.map(m => ({
    ...m,
    id: m.id || generateId(),
    createdAt: m.createdAt || now,
    updatedAt: now
  }));

  const records = (data.records || []).map(r => ({
    ...r,
    id: r.id || generateId(),
    createdAt: r.createdAt || now
  }));

  saveMedicines(medicines);
  saveRecords(records);
  if (data.settings) {
    saveSettings(data.settings);
  }

  return {
    medicineCount: medicines.length,
    recordCount: records.length
  };
}

/**
 * 清除全部数据
 */
function clearAllData() {
  saveMedicines([]);
  saveRecords([]);
  saveSettings(DEFAULT_SETTINGS);
}

// ============================================================
//  初始化 & 示例数据
// ============================================================

function initStorage() {
  const version = localStorage.getItem(STORAGE_KEY.version);
  if (!version) {
    localStorage.setItem(STORAGE_KEY.version, APP_VERSION);
    // 首次使用，写入示例数据
    if (getMedicines().length === 0) {
      seedDemoData();
    }
  }
}

function seedDemoData() {
  const today = new Date();
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const future30 = new Date(today); future30.setDate(future30.getDate() + 30);
  const future60 = new Date(today); future60.setDate(future60.getDate() + 60);
  const future90 = new Date(today); future90.setDate(future90.getDate() + 90);
  const past10 = new Date(today); past10.setDate(past10.getDate() - 10);
  const future5 = new Date(today); future5.setDate(future5.getDate() + 5);

  const demos = [
    {
      name: '阿莫西林胶囊', category: '感冒发烧', specification: '0.25g×24粒',
      quantity: 2, unit: '盒', expiryDate: fmt(future60),
      batch: '20250601', location: '客厅药箱', minStock: 1, notes: '饭后服用，一日三次'
    },
    {
      name: '布洛芬缓释胶囊', category: '感冒发烧', specification: '0.3g×20粒',
      quantity: 1, unit: '盒', expiryDate: fmt(future90),
      batch: '20260315', location: '卧室床头柜', minStock: 1, notes: '发烧38.5°C以上服用，每次1粒，间隔6小时'
    },
    {
      name: '蒙脱石散', category: '肠胃消化', specification: '3g×10袋',
      quantity: 3, unit: '盒', expiryDate: fmt(past10),
      batch: '20250120', location: '客厅药箱', minStock: 1, notes: '腹泻时服用，儿童减半'
    },
    {
      name: '创可贴', category: '外用药品', specification: '72mm×19mm',
      quantity: 15, unit: '片', expiryDate: fmt(future60),
      batch: '', location: '客厅药箱', minStock: 5, notes: '防水型'
    },
    {
      name: '左氧氟沙星滴眼液', category: '外用药品', specification: '5ml:24.4mg',
      quantity: 1, unit: '瓶', expiryDate: fmt(future90),
      openedDate: fmt(today), openedExpiryDays: 30,
      batch: '20251201', location: '卫生间', minStock: 1, notes: '⚠️开封后30天内使用！一日3次，每次1滴'
    },
    {
      name: '小儿氨酚黄那敏颗粒', category: '儿童用药', specification: '2g×12袋',
      quantity: 1, unit: '盒', expiryDate: fmt(future5),
      batch: '20250801', location: '客厅药箱', minStock: 1, notes: '儿童感冒用药，遵医嘱'
    },
    {
      name: '维生素C片', category: '保健品', specification: '100mg×100片',
      quantity: 1, unit: '瓶', expiryDate: fmt(future60),
      batch: '', location: '厨房', minStock: 1, notes: '每日1片，饭后含服'
    },
    {
      name: '碘伏消毒液', category: '急救药品', specification: '100ml',
      quantity: 1, unit: '瓶', expiryDate: fmt(future60),
      batch: '', location: '客厅药箱', minStock: 1, notes: '外伤消毒用'
    }
  ];

  demos.forEach(d => addMedicine(d));

  // 加一条示例用药记录
  const meds = getMedicines();
  if (meds.length > 0) {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(20, 30, 0, 0);
    addRecord({
      medicineId: meds[0].id,
      medicineName: meds[0].name,
      takenBy: '妈妈',
      dosage: '1粒',
      takenAt: yesterday.toISOString(),
      notes: '有点头痛'
    });
  }
}

// ============================================================
//  条码缓存 & 查询
// ============================================================

/**
 * 从本地缓存中查找条码对应的药品信息
 */
function lookupBarcode(barcode) {
  const cache = loadJSON(STORAGE_KEY.barcodeCache, {});
  return cache[barcode] || null;
}

/**
 * 保存条码→药品信息映射
 */
function saveBarcodeMapping(barcode, data) {
  const cache = loadJSON(STORAGE_KEY.barcodeCache, {});
  cache[barcode] = {
    name: data.name || '',
    category: data.category || '',
    specification: data.specification || '',
    updatedAt: new Date().toISOString()
  };
  saveJSON(STORAGE_KEY.barcodeCache, cache);
}

/**
 * 尝试从网络查询药品条码
 * 返回药品信息，或 null
 */
async function lookupBarcodeOnline(barcode) {
  // 校验：中国药品条码通常是 13 位 EAN-13，以 69 开头
  if (!barcode || barcode.length < 10) return null;

  try {
    // 尝试阿里云药品条码 API（需要 Key，这里用公开测试端点）
    // 如果不可用，会快速失败并回退到本地缓存
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const resp = await fetch(
      `https://api.allorigins.win/raw?url=${encodeURIComponent('https://api.jisuapi.com/barcode2/query?appkey=YOUR_KEY&barcode=' + barcode)}`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (resp.ok) {
      const json = await resp.json();
      if (json.status === 0 && json.result) {
        return {
          name: json.result.name || '',
          category: json.result.type || '',
          specification: json.result.spec || ''
        };
      }
    }
  } catch (e) {
    // 网络查询失败，静默回退
    console.log('条码在线查询不可用，使用本地缓存');
  }

  return null;
}

/**
 * 智能查询条码：先查本地缓存，再试在线
 */
async function smartLookupBarcode(barcode) {
  // 1. 先查本地
  const cached = lookupBarcode(barcode);
  if (cached) return cached;

  // 2. 再查在线
  const online = await lookupBarcodeOnline(barcode);
  if (online) {
    saveBarcodeMapping(barcode, online);
    return online;
  }

  // 3. 都没找到，返回条码号本身
  return { name: '', category: '', specification: '', barcode };
}

// 初始化
initStorage();
