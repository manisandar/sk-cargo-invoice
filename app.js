import { renderVoucherToCanvas, formatMoney, formatDisplayDate } from './voucher-renderer.js';

const DEFAULT_NOTES = 'Kpay 09404020208 (Phyo Thiha Kyaw)';
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Views & Navigation
const headerSubtitle = document.getElementById('header-subtitle');
const stepTabs = document.getElementById('step-tabs');
const tabDetails = document.getElementById('tab-details');
const tabItems = document.getElementById('tab-items');
const detailsView = document.getElementById('details-view');
const itemsView = document.getElementById('items-view');
const previewView = document.getElementById('preview-view');
const invoiceForm = document.getElementById('invoice-form');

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
const draftRateLabel = document.getElementById('draft-rate-label');
const draftKgEl = document.getElementById('draft-kg');
const draftLineTotalEl = document.getElementById('draft-line-total');
const modeKgBtn = document.getElementById('mode-kg-btn');
const modeQtyBtn = document.getElementById('mode-qty-btn');
const addItemBtn = document.getElementById('add-item-btn');

// Extras & Totals
const adjustmentsEl = document.getElementById('adjustments');
const exchangeRateEl = document.getElementById('exchange-rate');
const doorToDoorEl = document.getElementById('door-to-door');
const paymentNotesEl = document.getElementById('payment-notes');
const signNameEl = document.getElementById('sign-name');

const bdSubtotal = document.getElementById('bd-subtotal');
const bdAdjRow = document.getElementById('bd-adj-row');
const bdAdj = document.getElementById('bd-adj');
const bdFxRow = document.getElementById('bd-fx-row');
const bdFx = document.getElementById('bd-fx');
const bdDtdRow = document.getElementById('bd-dtd-row');
const bdDtd = document.getElementById('bd-dtd');
const bdTotal = document.getElementById('bd-total');
const dockTotalValue = document.getElementById('dock-total-value');

// Preview & Header Actions
const resetBtn = document.getElementById('reset-btn');
const installBtn = document.getElementById('install-btn');
const installDialog = document.getElementById('install-dialog');
const closeInstallDialog = document.getElementById('close-install-dialog');
const backToItemsBtn = document.getElementById('back-to-items-btn');
const backToDetailsBtn = document.getElementById('back-to-details-btn');
const newVoucherBtn = document.getElementById('new-voucher-btn');
const voucherCanvas = document.getElementById('voucher-canvas');
const voucherPreviewImg = document.getElementById('voucher-preview-img');
const printVoucherImg = document.getElementById('print-voucher-img');
const shareBtn = document.getElementById('share-btn');
const saveBtn = document.getElementById('save-btn');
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

// App State (Stateless — fresh on every load)
let submittedDate = '';
let dueDate = '';
let draftMode = 'kg';
let addedItems = [];
let nextItemId = 1;

let activeCalTarget = 'submitted'; // 'submitted' | 'due'
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();

let latestVoucherBlob = null;
let latestVoucherDataUrl = null;
let latestFilename = 'SK-Invoice.png';
let deferredInstallPrompt = null;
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

function getCurrency() {
  const checked = invoiceForm.querySelector('input[name="currency"]:checked');
  return checked ? checked.value : 'THB';
}

function getAdjSign() {
  const checked = invoiceForm.querySelector('input[name="adjSign"]:checked');
  return checked ? checked.value : '-';
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2500);
}

// =========================================================
// VIEW NAVIGATION (Details -> Items & Total -> Preview)
// =========================================================
function setActiveView(view) {
  detailsView.hidden = view !== 'details';
  itemsView.hidden = view !== 'items';
  previewView.hidden = view !== 'preview';
  stepTabs.hidden = view === 'preview';

  tabDetails.classList.toggle('is-active', view === 'details');
  tabItems.classList.toggle('is-active', view === 'items');
  if (view === 'details') {
    tabDetails.setAttribute('aria-current', 'step');
    tabItems.removeAttribute('aria-current');
    headerSubtitle.textContent = 'Step 1 of 2 · Details';
  } else if (view === 'items') {
    tabItems.setAttribute('aria-current', 'step');
    tabDetails.removeAttribute('aria-current');
    headerSubtitle.textContent = 'Step 2 of 2 · Items & Total';
  } else {
    headerSubtitle.textContent = 'Voucher Ready';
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
    const empty = document.createElement('div');
    calendarDaysEl.appendChild(empty);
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
  calMonth = (m ? m - 1 : new Date().getMonth());

  renderCalendarGrid();
  calendarDialog.showModal();
}

// =========================================================
// DRAFT ITEM & LIVE CALCULATIONS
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
  const currency = getCurrency();
  const adjSign = getAdjSign();
  const effectiveItems = getEffectiveItems();
  const subtotal = effectiveItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const adjustments = parseNum(adjustmentsEl.value);
  const exchangeRate = parseNum(exchangeRateEl.value);
  const doorToDoor = parseNum(doorToDoorEl.value);

  const afterAdj = adjSign === '+' ? subtotal + adjustments : Math.max(0, subtotal - adjustments);
  const afterFx = exchangeRate > 0 ? afterAdj * exchangeRate : afterAdj;
  const finalTotal = afterFx + doorToDoor;

  return {
    currency,
    adjSign,
    subtotal,
    adjustments,
    exchangeRate,
    doorToDoor,
    finalTotal,
  };
}

function renderAddedItems() {
  const currency = getCurrency();
  if (addedItems.length === 0) {
    addedItemsCard.hidden = true;
    addedItemsList.innerHTML = '';
    return;
  }

  addedItemsCard.hidden = false;
  addedItemsCount.textContent = `Added Items (${addedItems.length})`;
  const addedSub = addedItems.reduce((sum, it) => sum + it.lineTotal, 0);
  itemsSubtotalPill.textContent = formatMoney(addedSub, currency);

  addedItemsList.innerHTML = '';
  addedItems.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'added-item-row';

    const info = document.createElement('div');
    info.className = 'added-item-info';

    const desc = document.createElement('span');
    desc.className = 'added-item-desc';
    desc.textContent = `${idx + 1}. ${item.description}`;

    const meta = document.createElement('span');
    meta.className = 'added-item-meta';
    const formula = item.mode === 'qty'
      ? `${item.qty} qty × ${formatMoney(item.rate, currency)}`
      : `${item.kg.toFixed(2)} kg × ${formatMoney(item.rate, currency)}`;
    meta.textContent = formula;

    info.append(desc, meta);

    const right = document.createElement('div');
    right.className = 'added-item-right';

    const totalEl = document.createElement('span');
    totalEl.className = 'added-item-total';
    totalEl.textContent = formatMoney(item.lineTotal, currency);

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'remove-chip-btn';
    rmBtn.textContent = '✕';
    rmBtn.setAttribute('aria-label', `Remove ${item.description}`);
    rmBtn.addEventListener('click', () => {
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

  draftRateLabel.textContent = t.currency === 'MMK' ? 'Rate (Ks)' : 'Rate (฿)';
  draftLineTotalEl.textContent = formatMoney(draft.lineTotal, t.currency);
  bdSubtotal.textContent = formatMoney(t.subtotal, t.currency);

  if (t.adjustments > 0) {
    bdAdjRow.hidden = false;
    bdAdj.textContent = `${t.adjSign === '+' ? '+' : '−'} ${formatMoney(t.adjustments, t.currency)}`;
  } else {
    bdAdjRow.hidden = true;
  }

  if (t.exchangeRate > 0) {
    bdFxRow.hidden = false;
    bdFx.textContent = `× ${t.exchangeRate.toLocaleString('en-US', { maximumFractionDigits: 4 })}`;
  } else {
    bdFxRow.hidden = true;
  }

  if (t.doorToDoor > 0) {
    bdDtdRow.hidden = false;
    bdDtd.textContent = `+ ${formatMoney(t.doorToDoor, t.currency)}`;
  } else {
    bdDtdRow.hidden = true;
  }

  const formattedFinal = formatMoney(t.finalTotal, t.currency);
  bdTotal.textContent = formattedFinal;
  dockTotalValue.textContent = formattedFinal;

  if (addedItems.length > 0) {
    renderAddedItems();
  }
}

function clearDraftInputs() {
  draftDescEl.value = '';
  draftQtyEl.value = '1';
  draftRateEl.value = '';
  draftKgEl.value = '';
  draftMode = 'kg';
  modeKgBtn.setAttribute('aria-pressed', 'true');
  modeQtyBtn.setAttribute('aria-pressed', 'false');
}

function commitDraftItem() {
  const draft = getDraftItem();
  if (!draft.hasAnyValue) {
    showToast('Enter description, rate, or weight first');
    draftDescEl.focus();
    return;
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
  invoiceForm.reset();
  submittedDate = todayISO();
  dueDate = '';
  paymentNotesEl.value = DEFAULT_NOTES;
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

async function generateAndShowVoucher() {
  const totals = computeTotals();
  const effectiveItems = getEffectiveItems();
  const finalItems = effectiveItems.length > 0
    ? effectiveItems
    : [{ description: 'Cargo Item', qty: 1, rate: 0, kg: 0, mode: 'kg', lineTotal: 0 }];

  const data = {
    currency: totals.currency,
    adjSign: totals.adjSign,
    customerName: customerNameEl.value.trim(),
    address: customerAddressEl.value.trim(),
    batchOrder: batchOrderEl.value.trim(),
    invoiceNo: invoiceNoEl.value.trim(),
    submittedDate,
    dueDate,
    items: finalItems,
    notes: paymentNotesEl.value.trim(),
    signName: signNameEl.value.trim(),
    totals,
  };

  const invPart = sanitizeFilenamePart(data.invoiceNo) || sanitizeFilenamePart(data.customerName) || todayISO();
  latestFilename = `SK-Invoice-${invPart}.png`;

  const { blob, dataUrl } = await renderVoucherToCanvas(voucherCanvas, data);
  latestVoucherBlob = blob;
  latestVoucherDataUrl = dataUrl;

  voucherPreviewImg.src = dataUrl;
  printVoucherImg.src = dataUrl;

  setActiveView('preview');
}

// =========================================================
// EVENT LISTENERS
// =========================================================
tabDetails.addEventListener('click', () => setActiveView('details'));
tabItems.addEventListener('click', () => setActiveView('items'));
nextToItemsBtn.addEventListener('click', () => setActiveView('items'));
backToItemsBtn.addEventListener('click', () => setActiveView('items'));
backToDetailsBtn.addEventListener('click', () => setActiveView('details'));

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

// Stepper +/- Buttons (Eagle Plastic Tactile UX)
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

// Auto-select numeric input on focus for instant one-hand overwrite
[draftQtyEl, draftRateEl, draftKgEl, adjustmentsEl, exchangeRateEl, doorToDoorEl].forEach((el) => {
  el.addEventListener('focus', () => el.select());
  el.addEventListener('input', updateLiveTotals);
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

invoiceForm.addEventListener('change', (e) => {
  if (e.target.name === 'currency' || e.target.name === 'adjSign') {
    updateLiveTotals();
  }
});

invoiceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await generateAndShowVoucher();
});

resetBtn.addEventListener('click', () => {
  resetForm();
  setActiveView('details');
  showToast('Form cleared');
});

newVoucherBtn.addEventListener('click', () => {
  resetForm();
  setActiveView('details');
  showToast('Ready for a new voucher');
});

// Share / Save / Copy / Print
shareBtn.addEventListener('click', async () => {
  if (!latestVoucherBlob) return;
  const file = new File([latestVoucherBlob], latestFilename, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: `SK Cargo Invoice ${invoiceNoEl.value.trim() || ''}`.trim(),
        text: customerNameEl.value.trim()
          ? `SK Cargo Invoice for ${customerNameEl.value.trim()}`
          : 'SK Cargo Invoice Voucher',
      });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  triggerDownload();
  showToast('Image saved — ready to share');
});

function triggerDownload() {
  if (!latestVoucherDataUrl) return;
  const a = document.createElement('a');
  a.href = latestVoucherDataUrl;
  a.download = latestFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

saveBtn.addEventListener('click', () => {
  triggerDownload();
  showToast(`Saved ${latestFilename}`);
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
  showToast('Copy not supported here — use Share or Save PNG');
});

printBtn.addEventListener('click', () => {
  window.print();
});

// =========================================================
// PWA INSTALL PROMPT & SERVICE WORKER
// =========================================================
function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIOS() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (!isStandalone()) installBtn.hidden = false;
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  installBtn.hidden = true;
  showToast('App installed!');
});

if (!isStandalone() && isIOS()) {
  installBtn.hidden = false;
}

installBtn.addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    installBtn.hidden = true;
  } else {
    installDialog.showModal();
  }
});

closeInstallDialog.addEventListener('click', () => installDialog.close());
installDialog.addEventListener('click', (e) => {
  if (e.target === installDialog) installDialog.close();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Start fresh on load
resetForm();
setActiveView('details');
