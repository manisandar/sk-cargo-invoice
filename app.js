import {
  renderVoucherToCanvas,
  formatTHB,
  formatMMK,
  formatDisplayDate,
} from './voucher-renderer.js';

const SHEETS_API_URL =
  'https://script.google.com/macros/s/AKfycbyifvZTcOgGR1Oa8KAp836vwCqnBkZK1tGJPN9mMc6W1F7_F0SjVeoniyZoSMWAXAbs/exec';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Views & Navigation
const headerSubtitle = document.getElementById('header-subtitle');
const stepTabs = document.getElementById('step-tabs');
const tabDetails = document.getElementById('tab-details');
const tabItems = document.getElementById('tab-items');
const tabExtras = document.getElementById('tab-extras');
const tabHistory = document.getElementById('tab-history');
const detailsView = document.getElementById('details-view');
const itemsView = document.getElementById('items-view');
const extrasView = document.getElementById('extras-view');
const historyView = document.getElementById('history-view');
const previewView = document.getElementById('preview-view');
const invoiceForm = document.getElementById('invoice-form');

// History View Elements
const historySearchEl = document.getElementById('history-search');
const historyRefreshBtn = document.getElementById('history-refresh-btn');
const historyStatusEl = document.getElementById('history-status');
const historyListEl = document.getElementById('history-list');

// Step 1 Inputs
const customerNameEl = document.getElementById('customer-name');
const customerAddressEl = document.getElementById('customer-address');
const batchOrderEl = document.getElementById('batch-order');
const invoiceNoEl = document.getElementById('invoice-no');
const submittedDateBtn = document.getElementById('submitted-date-btn');
const submittedDateDisplay = document.getElementById('submitted-date-display');
const dueDateBtn = document.getElementById('due-date-btn');
const dueDateDisplay = document.getElementById('due-date-display');
const nextToItemsBtn = document.getElementById('next-to-items-btn');

// Step 2 Item Composer & Added List
const addedItemsCard = document.getElementById('added-items-card');
const addedItemsCount = document.getElementById('added-items-count');
const itemsSubtotalPill = document.getElementById('items-subtotal-pill');
const addedItemsList = document.getElementById('added-items-list');

const draftDescEl = document.getElementById('draft-desc');
const draftQtyEl = document.getElementById('draft-qty');
const draftRateEl = document.getElementById('draft-rate');
const draftKgEl = document.getElementById('draft-kg');
const draftLineTotalEl = document.getElementById('draft-line-total');
const modeKgBtn = document.getElementById('mode-kg-btn');
const modeQtyBtn = document.getElementById('mode-qty-btn');
const addItemBtn = document.getElementById('add-item-btn');
const step2SubtotalValue = document.getElementById('step2-subtotal-value');
const nextToExtrasBtn = document.getElementById('next-to-extras-btn');

// Step 3 Extras, Totals & Notes
const exchangeRateEl = document.getElementById('exchange-rate');
const doorToDoorEl = document.getElementById('door-to-door');
const discountLabel = document.getElementById('discount-label');
const discountInputEl = document.getElementById('discount-input');
const paymentNotesEl = document.getElementById('payment-notes');
const signNameEl = document.getElementById('sign-name');

const bdSubtotal = document.getElementById('bd-subtotal');
const bdFxRow = document.getElementById('bd-fx-row');
const bdFx = document.getElementById('bd-fx');
const bdConvertedRow = document.getElementById('bd-converted-row');
const bdConverted = document.getElementById('bd-converted');
const bdDtdRow = document.getElementById('bd-dtd-row');
const bdDtd = document.getElementById('bd-dtd');
const bdDiscRow = document.getElementById('bd-disc-row');
const bdDisc = document.getElementById('bd-disc');
const bdTotalMain = document.getElementById('bd-total-main');
const bdTotalSub = document.getElementById('bd-total-sub');
const dockTotalMain = document.getElementById('dock-total-main');
const dockTotalSub = document.getElementById('dock-total-sub');

// Step 4 Preview Actions
const backToExtrasBtn = document.getElementById('back-to-extras-btn');
const newVoucherBtn = document.getElementById('new-voucher-btn');
const voucherCanvas = document.getElementById('voucher-canvas');
const voucherPreviewImg = document.getElementById('voucher-preview-img');
const printVoucherImg = document.getElementById('print-voucher-img');
const shareBtn = document.getElementById('share-btn');
const copyBtn = document.getElementById('copy-btn');
const printBtn = document.getElementById('print-btn');
const toastEl = document.getElementById('toast');

// Calendar Modal
const calendarDialog = document.getElementById('calendar-dialog');
const calendarTitle = document.getElementById('calendar-title');
const calTodayBtn = document.getElementById('cal-today-btn');
const calClearBtn = document.getElementById('cal-clear-btn');
const calCloseBtn = document.getElementById('cal-close-btn');
const calPrevBtn = document.getElementById('cal-prev-btn');
const calNextBtn = document.getElementById('cal-next-btn');
const calMonthLabel = document.getElementById('cal-month-label');
const calendarDaysEl = document.getElementById('calendar-days');

const composerHeading = document.getElementById('composer-heading');
const addItemBtnLabel = addItemBtn.querySelector('span');

// State (Stateless — starts fresh each time)
let submittedDate = '';
let dueDate = '';
let draftMode = 'kg';
let addedItems = [];
let editingItemId = null;
let nextItemId = 1;

let activeCalTarget = 'submitted';
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();

let latestVoucherBlob = null;
let latestVoucherDataUrl = null;
let latestFilename = 'SK-Invoice.png';
let toastTimer = null;

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseNum(val) {
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/,/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2500);
}

/**
 * Formats Batch Order to always start with "SK " (e.g. "033" -> "SK 033", "SK 033" -> "SK 033").
 */
function formatBatchOrder(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  const withoutPrefix = cleaned.replace(/^sk\s*/i, '').trim();
  return withoutPrefix ? `SK ${withoutPrefix}` : 'SK';
}

/**
 * Formats Invoice # with automatic /YY suffix from current year (e.g. "0877" -> "0877/26", in 2027 -> "0877/27").
 */
function formatInvoiceNumber(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  if (/\/\d{2,4}$/.test(cleaned)) return cleaned;
  const yearSuffix = String(new Date().getFullYear()).slice(-2);
  return `${cleaned}/${yearSuffix}`;
}

// =========================================================
// VIEW NAVIGATION (Details -> Items -> Total -> Preview)
// =========================================================
let historyVouchers = [];
let historyLoaded = false;
let previewReturnView = 'extras';
let latestShareMeta = { invoiceNo: '', customerName: '' };

function setActiveView(view) {
  detailsView.hidden = view !== 'details';
  itemsView.hidden = view !== 'items';
  extrasView.hidden = view !== 'extras';
  historyView.hidden = view !== 'history';
  previewView.hidden = view !== 'preview';
  stepTabs.hidden = view === 'preview';

  const tabs = [
    { el: tabDetails, key: 'details', sub: 'Step 1 of 3 · Details' },
    { el: tabItems, key: 'items', sub: 'Step 2 of 3 · Items' },
    { el: tabExtras, key: 'extras', sub: 'Step 3 of 3 · Total & Notes' },
    { el: tabHistory, key: 'history', sub: 'Online Voucher History' },
  ];

  tabs.forEach(({ el, key, sub }) => {
    const active = view === key;
    el.classList.toggle('is-active', active);
    if (active) {
      el.setAttribute('aria-current', 'step');
      headerSubtitle.textContent = sub;
    } else {
      el.removeAttribute('aria-current');
    }
  });

  if (view === 'preview') {
    headerSubtitle.textContent = 'Voucher Ready';
    const backSpan = backToExtrasBtn.querySelector('span');
    if (backSpan) {
      backSpan.textContent = previewReturnView === 'history' ? 'History' : 'Edit';
    }
  }
  if (view === 'history' && !historyLoaded) {
    loadOnlineHistory();
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// =========================================================
// CUSTOM CALENDAR MODAL
// =========================================================
function updateDateButtons() {
  submittedDateDisplay.textContent = formatDisplayDate(submittedDate);
  if (dueDate) {
    dueDateDisplay.textContent = formatDisplayDate(dueDate);
    dueDateDisplay.classList.remove('is-placeholder');
  } else {
    dueDateDisplay.textContent = 'Optional';
    dueDateDisplay.classList.add('is-placeholder');
  }
}

function renderCalendarGrid() {
  calMonthLabel.textContent = `${MONTHS[calMonth]} ${calYear}`;
  calendarDaysEl.innerHTML = '';

  const firstWeekday = new Date(calYear, calMonth, 1).getDay();
  const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
  const today = todayISO();
  const selected = activeCalTarget === 'submitted' ? submittedDate : dueDate;

  for (let i = 0; i < firstWeekday; i++) {
    calendarDaysEl.appendChild(document.createElement('div'));
  }

  for (let d = 1; d <= totalDays; d++) {
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const weekday = (firstWeekday + d - 1) % 7;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cal-day-btn';
    btn.textContent = String(d);

    if (weekday === 0 || weekday === 6) btn.classList.add('is-weekend');
    if (iso === today) btn.classList.add('is-today');
    if (iso === selected) btn.classList.add('is-selected');

    btn.addEventListener('click', () => {
      if (activeCalTarget === 'submitted') {
        submittedDate = iso;
      } else {
        dueDate = iso;
      }
      updateDateButtons();
      calendarDialog.close();
    });

    calendarDaysEl.appendChild(btn);
  }
}

function openCalendar(target) {
  activeCalTarget = target;
  calendarTitle.textContent = target === 'submitted' ? 'Submitted On' : 'Due Date';
  calClearBtn.hidden = target === 'submitted';

  const currentIso = (target === 'submitted' ? submittedDate : dueDate) || todayISO();
  const [y, m] = currentIso.split('-').map(Number);
  calYear = y || new Date().getFullYear();
  calMonth = m ? m - 1 : new Date().getMonth();

  renderCalendarGrid();
  calendarDialog.showModal();
}

// =========================================================
// ITEMS & AUTOMATIC THB / MMK TOTALS ENGINE
// =========================================================
function getDraftItem() {
  const description = draftDescEl.value.trim();
  const qty = parseNum(draftQtyEl.value);
  const rate = parseNum(draftRateEl.value);
  const kg = parseNum(draftKgEl.value);
  const hasAnyValue = Boolean(description || rate > 0 || kg > 0);
  const lineTotal = draftMode === 'qty' ? rate * qty : rate * kg;
  return {
    description,
    qty,
    rate,
    kg,
    mode: draftMode,
    lineTotal,
    hasAnyValue,
  };
}

function getEffectiveItems() {
  const draft = getDraftItem();
  if (editingItemId !== null) {
    return addedItems.map((item, idx) =>
      item.id === editingItemId
        ? {
            id: item.id,
            description: draft.description || `Item ${idx + 1}`,
            qty: draft.qty,
            rate: draft.rate,
            kg: draft.kg,
            mode: draft.mode,
            lineTotal: draft.lineTotal,
          }
        : item
    );
  }
  const list = [...addedItems];
  if (draft.hasAnyValue) {
    list.push({
      id: -1,
      description: draft.description || `Item ${list.length + 1}`,
      qty: draft.qty,
      rate: draft.rate,
      kg: draft.kg,
      mode: draft.mode,
      lineTotal: draft.lineTotal,
    });
  }
  return list;
}

function computeTotals() {
  const effectiveItems = getEffectiveItems();
  const subtotalTHB = effectiveItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const exchangeRate = parseNum(exchangeRateEl.value);
  const doorToDoorMMK = parseNum(doorToDoorEl.value);
  const discount = parseNum(discountInputEl.value);
  const hasExchange = exchangeRate > 0;

  let convertedMMK = 0;
  let finalTHB = 0;
  let finalMMK = 0;

  if (hasExchange) {
    // Exchange rate added: subtotal converts to MMK, Door to Door (MMK) added, Discount (MMK) deducted
    convertedMMK = subtotalTHB * exchangeRate;
    finalMMK = Math.max(0, convertedMMK + doorToDoorMMK - discount);
  } else {
    // No exchange rate: Subtotal - Discount in THB; Door to Door shown on 2nd line in MMK
    finalTHB = Math.max(0, subtotalTHB - discount);
    finalMMK = doorToDoorMMK;
  }

  return {
    subtotalTHB,
    exchangeRate,
    hasExchange,
    convertedMMK,
    doorToDoorMMK,
    discount,
    finalTHB,
    finalMMK,
  };
}

function startEditingItem(item, index) {
  editingItemId = item.id;
  draftDescEl.value = item.description;
  draftQtyEl.value = item.qty > 0 ? String(item.qty) : '';
  draftRateEl.value = item.rate > 0 ? String(item.rate) : '';
  draftKgEl.value = item.kg > 0 ? item.kg.toFixed(2) : '';
  draftMode = item.mode || 'kg';
  modeKgBtn.setAttribute('aria-pressed', String(draftMode === 'kg'));
  modeQtyBtn.setAttribute('aria-pressed', String(draftMode === 'qty'));

  composerHeading.textContent = `Editing Item #${index + 1}`;
  if (addItemBtnLabel) addItemBtnLabel.textContent = 'Update Item';

  renderAddedItems();
  updateLiveTotals();
  draftDescEl.focus();
}

function renderAddedItems() {
  if (addedItems.length === 0) {
    addedItemsCard.hidden = true;
    addedItemsList.innerHTML = '';
    return;
  }

  addedItemsCard.hidden = false;
  addedItemsCount.textContent = `Added Items (${addedItems.length}) · Tap to edit`;
  const addedSub = addedItems.reduce((sum, it) => sum + it.lineTotal, 0);
  itemsSubtotalPill.textContent = formatTHB(addedSub);

  addedItemsList.innerHTML = '';
  addedItems.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'added-item-row';
    if (item.id === editingItemId) {
      row.classList.add('is-editing');
    }
    row.setAttribute('role', 'button');
    row.setAttribute('tabindex', '0');
    row.setAttribute('aria-label', `Edit ${item.description}`);

    row.addEventListener('click', () => startEditingItem(item, idx));
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        startEditingItem(item, idx);
      }
    });

    const info = document.createElement('div');
    info.className = 'added-item-info';

    const desc = document.createElement('span');
    desc.className = 'added-item-desc';
    desc.textContent = `${idx + 1}. ${item.description}`;

    const meta = document.createElement('span');
    meta.className = 'added-item-meta';
    meta.textContent =
      item.mode === 'qty'
        ? `${item.qty} qty × ${formatTHB(item.rate)}`
        : `${item.kg.toFixed(2)} kg × ${formatTHB(item.rate)}`;

    info.append(desc, meta);

    const right = document.createElement('div');
    right.className = 'added-item-right';

    const totalEl = document.createElement('span');
    totalEl.className = 'added-item-total';
    totalEl.textContent = formatTHB(item.lineTotal);

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'remove-chip-btn';
    rmBtn.textContent = '✕';
    rmBtn.setAttribute('aria-label', `Remove ${item.description}`);
    rmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (editingItemId === item.id) {
        clearDraftInputs();
      }
      addedItems = addedItems.filter((it) => it.id !== item.id);
      renderAddedItems();
      updateLiveTotals();
    });

    right.append(totalEl, rmBtn);
    row.append(info, right);
    addedItemsList.appendChild(row);
  });
}

function updateLiveTotals() {
  const t = computeTotals();
  const draft = getDraftItem();

  draftLineTotalEl.textContent = formatTHB(draft.lineTotal);
  step2SubtotalValue.textContent = formatTHB(t.subtotalTHB);
  bdSubtotal.textContent = formatTHB(t.subtotalTHB);

  // Update Discount label currency dynamically
  discountLabel.textContent = t.hasExchange
    ? 'Discount (Ks MMK · Optional)'
    : 'Discount (฿ THB · Optional)';

  if (t.hasExchange) {
    bdFxRow.hidden = false;
    bdFx.textContent = `× ${t.exchangeRate.toLocaleString('en-US', { maximumFractionDigits: 4 })}`;
    bdConvertedRow.hidden = false;
    bdConverted.textContent = formatMMK(t.convertedMMK);
  } else {
    bdFxRow.hidden = true;
    bdConvertedRow.hidden = true;
  }

  if (t.doorToDoorMMK > 0) {
    bdDtdRow.hidden = false;
    bdDtd.textContent = `+ ${formatMMK(t.doorToDoorMMK)}`;
  } else {
    bdDtdRow.hidden = true;
  }

  if (t.discount > 0) {
    bdDiscRow.hidden = false;
    bdDisc.textContent = t.hasExchange
      ? `− ${formatMMK(t.discount)}`
      : `− ${formatTHB(t.discount)}`;
  } else {
    bdDiscRow.hidden = true;
  }

  // Final total lines
  if (t.hasExchange) {
    const mmkText = formatMMK(t.finalMMK);
    bdTotalMain.textContent = mmkText;
    bdTotalSub.hidden = true;
    dockTotalMain.textContent = mmkText;
    dockTotalSub.hidden = true;
  } else {
    const thbText = formatTHB(t.finalTHB);
    bdTotalMain.textContent = thbText;
    dockTotalMain.textContent = thbText;
    if (t.doorToDoorMMK > 0) {
      const dtdLine = `+ ${formatMMK(t.doorToDoorMMK)}`;
      bdTotalSub.textContent = dtdLine;
      bdTotalSub.hidden = false;
      dockTotalSub.textContent = dtdLine;
      dockTotalSub.hidden = false;
    } else {
      bdTotalSub.hidden = true;
      dockTotalSub.hidden = true;
    }
  }
}

function clearDraftInputs() {
  editingItemId = null;
  draftDescEl.value = '';
  draftQtyEl.value = '1';
  draftRateEl.value = '';
  draftKgEl.value = '';
  draftMode = 'kg';
  modeKgBtn.setAttribute('aria-pressed', 'true');
  modeQtyBtn.setAttribute('aria-pressed', 'false');
  composerHeading.textContent = 'Item Entry';
  if (addItemBtnLabel) addItemBtnLabel.textContent = 'Add Item & Enter Next';
}

function commitDraftItem() {
  const draft = getDraftItem();
  if (!draft.hasAnyValue) {
    showToast('Enter description, rate, or weight first');
    draftDescEl.focus();
    return;
  }

  if (editingItemId !== null) {
    const idx = addedItems.findIndex((it) => it.id === editingItemId);
    if (idx !== -1) {
      addedItems[idx] = {
        id: editingItemId,
        description: draft.description || `Item ${idx + 1}`,
        qty: draft.qty,
        rate: draft.rate,
        kg: draft.kg,
        mode: draft.mode,
        lineTotal: draft.lineTotal,
      };
      clearDraftInputs();
      renderAddedItems();
      updateLiveTotals();
      showToast(`Updated item #${idx + 1}`);
      return;
    }
  }

  addedItems.push({
    id: nextItemId++,
    description: draft.description || `Item ${addedItems.length + 1}`,
    qty: draft.qty,
    rate: draft.rate,
    kg: draft.kg,
    mode: draft.mode,
    lineTotal: draft.lineTotal,
  });

  clearDraftInputs();
  renderAddedItems();
  updateLiveTotals();
  showToast(`Added item #${addedItems.length}`);
  draftDescEl.focus();
}

function resetForm() {
  editingVoucherId = null;
  setCreateButtonLabel();
  invoiceForm.reset();
  submittedDate = todayISO();
  dueDate = '';
  paymentNotesEl.value = '';
  signNameEl.value = '';
  addedItems = [];
  clearDraftInputs();
  updateDateButtons();
  renderAddedItems();
  updateLiveTotals();
}

function sanitizeFilenamePart(str) {
  return String(str || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function openVoucherPreview(data, returnTo = 'extras') {
  previewReturnView = returnTo;
  latestShareMeta = {
    invoiceNo: data.invoiceNo || '',
    customerName: data.customerName || '',
  };

  const invPart =
    sanitizeFilenamePart(data.invoiceNo) ||
    sanitizeFilenamePart(data.customerName) ||
    todayISO();
  latestFilename = `SK-Invoice-${invPart}.png`;

  const { blob, dataUrl } = await renderVoucherToCanvas(voucherCanvas, data);
  latestVoucherBlob = blob;
  latestVoucherDataUrl = dataUrl;

  voucherPreviewImg.src = dataUrl;
  printVoucherImg.src = dataUrl;

  setActiveView('preview');
}

async function saveVoucherToSheets(voucher) {
  try {
    const res = await fetch(SHEETS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ voucher }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.ok !== false) {
      historyVouchers = [voucher, ...historyVouchers.filter((v) => v.id !== voucher.id)];
      if (historyLoaded) renderHistoryList();
      showToast('Saved to online history');
    } else {
      showToast('Voucher ready (cloud save failed)');
    }
  } catch {
    showToast('Voucher ready (offline — not synced)');
  }
}

const deleteDialog = document.getElementById('delete-dialog');
const deleteDialogDesc = document.getElementById('delete-dialog-desc');
const deleteCancelBtn = document.getElementById('delete-cancel-btn');
const deleteConfirmBtn = document.getElementById('delete-confirm-btn');
let pendingDeleteVoucher = null;

function promptDeleteVoucher(voucher) {
  pendingDeleteVoucher = voucher;
  const label = [voucher.invoiceNo, voucher.customerName].filter(Boolean).join(' · ') || 'this voucher';
  deleteDialogDesc.textContent = `Delete "${label}" permanently from online history?`;
  deleteConfirmBtn.disabled = false;
  deleteConfirmBtn.textContent = 'Delete';
  deleteDialog.showModal();
}

async function deleteVoucherFromSheets(voucher) {
  deleteConfirmBtn.disabled = true;
  deleteConfirmBtn.textContent = 'Deleting...';
  try {
    const res = await fetch(SHEETS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'delete', id: voucher.id }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.ok !== false) {
      historyVouchers = historyVouchers.filter((v) => v.id !== voucher.id);
      renderHistoryList();
      deleteDialog.close();
      showToast('Voucher deleted');
    } else {
      deleteConfirmBtn.disabled = false;
      deleteConfirmBtn.textContent = 'Delete';
      showToast('Could not delete — try refreshing');
    }
  } catch {
    deleteConfirmBtn.disabled = false;
    deleteConfirmBtn.textContent = 'Delete';
    showToast('Offline — connect to internet to delete');
  }
}

deleteCancelBtn.addEventListener('click', () => {
  pendingDeleteVoucher = null;
  deleteDialog.close();
});

deleteDialog.addEventListener('click', (e) => {
  if (e.target === deleteDialog) {
    pendingDeleteVoucher = null;
    deleteDialog.close();
  }
});

deleteConfirmBtn.addEventListener('click', () => {
  if (pendingDeleteVoucher) {
    deleteVoucherFromSheets(pendingDeleteVoucher);
  }
});

const createVoucherBtnLabel = document.querySelector('#create-voucher-btn span');
let editingVoucherId = null;

function setCreateButtonLabel() {
  if (createVoucherBtnLabel) {
    createVoucherBtnLabel.textContent = editingVoucherId ? 'Update Voucher' : 'Create Voucher';
  }
}

function editHistoryVoucher(v) {
  editingVoucherId = v.id || null;
  setCreateButtonLabel();

  customerNameEl.value = v.customerName || '';
  customerAddressEl.value = v.address || '';

  // Strip auto "SK " prefix so the SK prefix input shows just the number
  const rawBatch = String(v.batchOrder || '').replace(/^sk\s*/i, '').trim();
  batchOrderEl.value = rawBatch;

  // Strip trailing /YY year suffix so Invoice # input stays clean
  const rawInv = String(v.invoiceNo || '').replace(/\/\d{2}$/, '').trim();
  invoiceNoEl.value = rawInv;

  submittedDate = v.submittedDate || todayISO();
  dueDate = v.dueDate || '';
  updateDateButtons();

  // Load saved items into addedItems
  addedItems = (v.items || []).map((it) => ({
    id: nextItemId++,
    description: it.description || '',
    qty: Number(it.qty) || 0,
    rate: Number(it.rate) || 0,
    kg: Number(it.kg) || 0,
    mode: it.mode === 'qty' ? 'qty' : 'kg',
    lineTotal: Number(it.lineTotal) || 0,
  }));
  clearDraftInputs();
  renderAddedItems();

  const t = v.totals || {};
  exchangeRateEl.value = t.exchangeRate > 0 ? String(t.exchangeRate) : '';
  doorToDoorEl.value = t.doorToDoorMMK > 0 ? String(t.doorToDoorMMK) : '';
  discountInputEl.value = t.discount > 0 ? String(t.discount) : '';
  paymentNotesEl.value = v.notes || '';
  signNameEl.value = v.signName || '';

  updateLiveTotals();
  setActiveView('details');
  showToast(`Editing ${v.invoiceNo || v.customerName || 'voucher'}`);
}

function renderHistoryList() {
  const q = (historySearchEl.value || '').trim().toLowerCase();
  const filtered = historyVouchers.filter((v) => {
    if (!q) return true;
    const itemText = (v.items || []).map((it) => it.description || '').join(' ');
    const hay = [
      v.invoiceNo,
      v.batchOrder,
      v.customerName,
      v.address,
      v.submittedDate,
      itemText,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  historyListEl.innerHTML = '';

  if (filtered.length === 0) {
    historyStatusEl.hidden = false;
    historyStatusEl.textContent = q
      ? 'No matching vouchers found.'
      : 'No vouchers saved in online history yet.';
    return;
  }

  historyStatusEl.hidden = true;

  filtered.forEach((v) => {
    const card = document.createElement('article');
    card.className = 'history-card';

    const top = document.createElement('div');
    top.className = 'history-card-top';

    const badges = document.createElement('div');
    badges.className = 'history-badges';

    const inv = document.createElement('span');
    inv.className = 'history-inv';
    inv.textContent = v.invoiceNo || 'No Inv #';
    badges.appendChild(inv);

    if (v.batchOrder) {
      const batch = document.createElement('span');
      batch.className = 'history-batch';
      batch.textContent = v.batchOrder;
      badges.appendChild(batch);
    }

    const dateEl = document.createElement('span');
    dateEl.className = 'history-date';
    dateEl.textContent = formatDisplayDate(v.submittedDate);

    top.append(badges, dateEl);

    const customer = document.createElement('div');
    customer.className = 'history-customer';
    customer.textContent = v.customerName || 'Unnamed Customer';

    const meta = document.createElement('div');
    meta.className = 'history-meta';
    const itemsPreview = (v.items || [])
      .map((it) => it.description)
      .filter(Boolean)
      .join(', ');
    meta.textContent = [v.address, itemsPreview].filter(Boolean).join(' · ') || 'Cargo Invoice';

    const bottom = document.createElement('div');
    bottom.className = 'history-card-bottom';

    const totalWrap = document.createElement('div');
    totalWrap.className = 'history-total-wrap';

    const t = v.totals || {};
    const mainTotal = document.createElement('span');
    mainTotal.className = 'history-total-main';
    if (t.hasExchange) {
      mainTotal.textContent = formatMMK(t.finalMMK || 0);
      totalWrap.appendChild(mainTotal);
    } else {
      mainTotal.textContent = formatTHB(t.finalTHB || 0);
      totalWrap.appendChild(mainTotal);
      if (t.doorToDoorMMK > 0) {
        const subTotal = document.createElement('span');
        subTotal.className = 'history-total-sub';
        subTotal.textContent = `+ ${formatMMK(t.doorToDoorMMK)}`;
        totalWrap.appendChild(subTotal);
      }
    }

    bottom.appendChild(totalWrap);

    // Consistent 3-Button Row: View | Edit | Delete
    const btnRow = document.createElement('div');
    btnRow.className = 'history-btn-row';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'history-btn history-btn-view';
    viewBtn.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg><span>View</span>';
    viewBtn.addEventListener('click', () => openVoucherPreview(v, 'history'));

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'history-btn history-btn-edit';
    editBtn.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"></path></svg><span>Edit</span>';
    editBtn.addEventListener('click', () => editHistoryVoucher(v));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'history-btn history-btn-delete';
    delBtn.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg><span>Delete</span>';
    delBtn.addEventListener('click', () => promptDeleteVoucher(v));

    btnRow.append(viewBtn, editBtn, delBtn);
    card.append(top, customer, meta, bottom, btnRow);

    historyListEl.appendChild(card);
  });
}

async function loadOnlineHistory() {
  historyStatusEl.hidden = false;
  historyStatusEl.textContent = 'Loading online history...';
  try {
    const res = await fetch(SHEETS_API_URL, { method: 'GET' });
    const json = await res.json();
    if (json && json.ok && Array.isArray(json.vouchers)) {
      historyVouchers = json.vouchers;
      historyLoaded = true;
      renderHistoryList();
    } else {
      historyStatusEl.textContent = 'Could not load history. Tap refresh to retry.';
    }
  } catch {
    historyStatusEl.textContent = 'Offline — connect to internet and tap refresh.';
  }
}

async function updateVoucherInSheets(oldId, voucher) {
  try {
    // Delete old row first, then append updated row (works with existing Apps Script)
    await fetch(SHEETS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'delete', id: oldId }),
    });
    const res = await fetch(SHEETS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ voucher }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.ok !== false) {
      historyVouchers = [voucher, ...historyVouchers.filter((v) => v.id !== oldId && v.id !== voucher.id)];
      if (historyLoaded) renderHistoryList();
      showToast('Voucher updated in online history');
    } else {
      showToast('Voucher ready (cloud update failed)');
    }
  } catch {
    showToast('Voucher ready (offline — not synced)');
  }
}

async function generateAndShowVoucher() {
  const totals = computeTotals();
  const effectiveItems = getEffectiveItems();
  const finalItems =
    effectiveItems.length > 0
      ? effectiveItems
      : [{ description: 'Cargo Item', qty: 1, rate: 0, kg: 0, mode: 'kg', lineTotal: 0 }];

  const formattedInvoice = formatInvoiceNumber(invoiceNoEl.value);
  const formattedBatch = formatBatchOrder(batchOrderEl.value);
  const wasEditingId = editingVoucherId;

  const data = {
    id: wasEditingId || `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    customerName: customerNameEl.value.trim(),
    address: customerAddressEl.value.trim(),
    batchOrder: formattedBatch,
    invoiceNo: formattedInvoice,
    submittedDate,
    dueDate,
    items: finalItems,
    notes: paymentNotesEl.value.trim(),
    signName: signNameEl.value.trim(),
    totals,
  };

  editingVoucherId = data.id;
  setCreateButtonLabel();

  await openVoucherPreview(data, 'extras');
  if (wasEditingId) {
    updateVoucherInSheets(wasEditingId, data);
  } else {
    saveVoucherToSheets(data);
  }
}

// =========================================================
// EVENT LISTENERS
// =========================================================
tabDetails.addEventListener('click', () => setActiveView('details'));
tabItems.addEventListener('click', () => setActiveView('items'));
tabExtras.addEventListener('click', () => setActiveView('extras'));
tabHistory.addEventListener('click', () => setActiveView('history'));
nextToItemsBtn.addEventListener('click', () => setActiveView('items'));
nextToExtrasBtn.addEventListener('click', () => setActiveView('extras'));
backToExtrasBtn.addEventListener('click', () => setActiveView(previewReturnView));

historySearchEl.addEventListener('input', renderHistoryList);
historyRefreshBtn.addEventListener('click', () => {
  loadOnlineHistory();
  showToast('Refreshing history...');
});

submittedDateBtn.addEventListener('click', () => openCalendar('submitted'));
dueDateBtn.addEventListener('click', () => openCalendar('due'));

calPrevBtn.addEventListener('click', () => {
  if (calMonth === 0) {
    calYear -= 1;
    calMonth = 11;
  } else {
    calMonth -= 1;
  }
  renderCalendarGrid();
});

calNextBtn.addEventListener('click', () => {
  if (calMonth === 11) {
    calYear += 1;
    calMonth = 0;
  } else {
    calMonth += 1;
  }
  renderCalendarGrid();
});

calTodayBtn.addEventListener('click', () => {
  const today = todayISO();
  if (activeCalTarget === 'submitted') {
    submittedDate = today;
  } else {
    dueDate = today;
  }
  updateDateButtons();
  calendarDialog.close();
});

calClearBtn.addEventListener('click', () => {
  dueDate = '';
  updateDateButtons();
  calendarDialog.close();
});

calCloseBtn.addEventListener('click', () => calendarDialog.close());
calendarDialog.addEventListener('click', (e) => {
  if (e.target === calendarDialog) calendarDialog.close();
});

// Stepper +/- Buttons
document.querySelectorAll('[data-stepper]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const field = btn.dataset.stepper;
    const delta = parseFloat(btn.dataset.delta);
    const inputEl = field === 'qty' ? draftQtyEl : field === 'rate' ? draftRateEl : draftKgEl;
    const current = parseNum(inputEl.value);
    const next = Math.max(0, Math.round((current + delta) * 100) / 100);
    inputEl.value = field === 'kg' ? (next > 0 ? next.toFixed(2) : '') : (next > 0 ? String(next) : '');
    updateLiveTotals();
  });
});

function toLatinDigits(str) {
  return String(str || '').replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 0x1040));
}

function sanitizeInteger(str) {
  return toLatinDigits(str).replace(/[^0-9]/g, '');
}

function sanitizeDecimal(str) {
  const cleaned = toLatinDigits(str).replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
}

// Strict integer-only inputs (0-9 only)
[batchOrderEl, invoiceNoEl, draftQtyEl].forEach((el) => {
  el.addEventListener('focus', () => el.select());
  el.addEventListener('input', () => {
    const clean = sanitizeInteger(el.value);
    if (el.value !== clean) el.value = clean;
    if (el === draftQtyEl) updateLiveTotals();
  });
});

// Strict decimal-only inputs (0-9 and single decimal point only)
[draftRateEl, draftKgEl, exchangeRateEl, doorToDoorEl, discountInputEl].forEach((el) => {
  el.addEventListener('focus', () => el.select());
  el.addEventListener('input', () => {
    const clean = sanitizeDecimal(el.value);
    if (el.value !== clean) el.value = clean;
    updateLiveTotals();
  });
});

draftDescEl.addEventListener('input', updateLiveTotals);

modeKgBtn.addEventListener('click', () => {
  draftMode = 'kg';
  modeKgBtn.setAttribute('aria-pressed', 'true');
  modeQtyBtn.setAttribute('aria-pressed', 'false');
  updateLiveTotals();
});

modeQtyBtn.addEventListener('click', () => {
  draftMode = 'qty';
  modeQtyBtn.setAttribute('aria-pressed', 'true');
  modeKgBtn.setAttribute('aria-pressed', 'false');
  updateLiveTotals();
});

addItemBtn.addEventListener('click', commitDraftItem);

invoiceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await generateAndShowVoucher();
});

newVoucherBtn.addEventListener('click', () => {
  resetForm();
  setActiveView('details');
  showToast('Ready for a new voucher');
});

// Share / Copy / Print
shareBtn.addEventListener('click', async () => {
  if (!latestVoucherBlob) return;
  const file = new File([latestVoucherBlob], latestFilename, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: `SK Cargo Invoice ${latestShareMeta.invoiceNo}`.trim(),
        text: latestShareMeta.customerName
          ? `SK Cargo Invoice for ${latestShareMeta.customerName}`
          : 'SK Cargo Invoice Voucher',
      });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  // Fallback if Web Share API with files is unavailable
  if (latestVoucherDataUrl) {
    const a = document.createElement('a');
    a.href = latestVoucherDataUrl;
    a.download = latestFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Voucher downloaded — ready to share');
  }
});

copyBtn.addEventListener('click', async () => {
  if (!latestVoucherBlob) return;
  if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': latestVoucherBlob }),
      ]);
      showToast('Voucher image copied!');
      return;
    } catch {
      // Fallback below
    }
  }
  showToast('Copy not supported here — use Share');
});

printBtn.addEventListener('click', () => {
  window.print();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Start fresh on load
resetForm();
setActiveView('details');
