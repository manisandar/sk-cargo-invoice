import { renderVoucherToCanvas, formatMoney } from './voucher-renderer.js';

const DEFAULT_NOTES = 'Kpay 09404020208 (Phyo Thiha Kyaw)';

// DOM Elements
const formView = document.getElementById('form-view');
const previewView = document.getElementById('preview-view');
const invoiceForm = document.getElementById('invoice-form');
const itemsListEl = document.getElementById('items-list');
const addItemBtn = document.getElementById('add-item-btn');
const resetBtn = document.getElementById('reset-btn');
const installBtn = document.getElementById('install-btn');
const installDialog = document.getElementById('install-dialog');
const closeInstallDialog = document.getElementById('close-install-dialog');

const submittedDateEl = document.getElementById('submitted-date');
const dueDateEl = document.getElementById('due-date');
const customerNameEl = document.getElementById('customer-name');
const customerAddressEl = document.getElementById('customer-address');
const batchOrderEl = document.getElementById('batch-order');
const invoiceNoEl = document.getElementById('invoice-no');
const adjustmentsEl = document.getElementById('adjustments');
const exchangeRateEl = document.getElementById('exchange-rate');
const doorToDoorEl = document.getElementById('door-to-door');
const paymentNotesEl = document.getElementById('payment-notes');
const signNameEl = document.getElementById('sign-name');

const itemsSubtotalPill = document.getElementById('items-subtotal-pill');
const bdSubtotal = document.getElementById('bd-subtotal');
const bdAdjRow = document.getElementById('bd-adj-row');
const bdAdj = document.getElementById('bd-adj');
const bdFxRow = document.getElementById('bd-fx-row');
const bdFx = document.getElementById('bd-fx');
const bdDtdRow = document.getElementById('bd-dtd-row');
const bdDtd = document.getElementById('bd-dtd');
const bdTotal = document.getElementById('bd-total');
const dockTotalValue = document.getElementById('dock-total-value');

const backToEditBtn = document.getElementById('back-to-edit-btn');
const newVoucherBtn = document.getElementById('new-voucher-btn');
const voucherCanvas = document.getElementById('voucher-canvas');
const voucherPreviewImg = document.getElementById('voucher-preview-img');
const printVoucherImg = document.getElementById('print-voucher-img');
const shareBtn = document.getElementById('share-btn');
const saveBtn = document.getElementById('save-btn');
const copyBtn = document.getElementById('copy-btn');
const printBtn = document.getElementById('print-btn');
const toastEl = document.getElementById('toast');

let nextItemId = 1;
let items = [];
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
  }, 2600);
}

function createEmptyItem() {
  return {
    id: nextItemId++,
    description: '',
    qty: '1',
    rate: '',
    kg: '',
    mode: 'kg', // 'kg' (Rate × Kg) or 'qty' (Rate × Qty)
  };
}

function computeLineTotal(item) {
  const rate = parseNum(item.rate);
  const kg = parseNum(item.kg);
  const qty = parseNum(item.qty);
  return item.mode === 'qty' ? rate * qty : rate * kg;
}

function computeTotals() {
  const currency = getCurrency();
  const adjSign = getAdjSign();
  const subtotal = items.reduce((sum, item) => sum + computeLineTotal(item), 0);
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

function updateLiveTotals() {
  const t = computeTotals();

  itemsSubtotalPill.textContent = formatMoney(t.subtotal, t.currency);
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

  // Update per-row totals in place without losing input focus
  items.forEach((item) => {
    const lineEl = itemsListEl.querySelector(`[data-line-total="${item.id}"]`);
    if (lineEl) {
      lineEl.textContent = formatMoney(computeLineTotal(item), t.currency);
    }
  });
}

function renderItemsList() {
  const currency = getCurrency();
  itemsListEl.innerHTML = '';

  items.forEach((item, index) => {
    const card = document.createElement('div');
    card.className = 'item-card';
    card.dataset.itemId = String(item.id);

    const topBar = document.createElement('div');
    topBar.className = 'item-top-bar';

    const badge = document.createElement('span');
    badge.className = 'item-badge';
    badge.textContent = `Item #${index + 1}`;
    topBar.appendChild(badge);

    if (items.length > 1) {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'item-remove-btn';
      removeBtn.textContent = 'Remove';
      removeBtn.setAttribute('aria-label', `Remove item ${index + 1}`);
      removeBtn.addEventListener('click', () => {
        items = items.filter((it) => it.id !== item.id);
        renderItemsList();
        updateLiveTotals();
      });
      topBar.appendChild(removeBtn);
    }

    // Description field
    const descField = document.createElement('div');
    descField.className = 'field';
    const descLabel = document.createElement('label');
    descLabel.htmlFor = `item-desc-${item.id}`;
    descLabel.textContent = 'Description';
    const descInput = document.createElement('input');
    descInput.type = 'text';
    descInput.id = `item-desc-${item.id}`;
    descInput.placeholder = 'e.g. 1ပေပတ်လည်';
    descInput.value = item.description;
    descInput.enterKeyhint = 'next';
    descInput.addEventListener('input', (e) => {
      item.description = e.target.value;
    });
    descField.append(descLabel, descInput);

    // Qty, Rate, Kg grid
    const metricsGrid = document.createElement('div');
    metricsGrid.className = 'item-metrics-grid';

    const makeMetric = (labelText, key, placeholder, inputMode) => {
      const wrap = document.createElement('div');
      wrap.className = 'field';
      const lbl = document.createElement('label');
      lbl.htmlFor = `item-${key}-${item.id}`;
      lbl.textContent = labelText;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.id = `item-${key}-${item.id}`;
      inp.inputMode = inputMode;
      inp.placeholder = placeholder;
      inp.value = item[key];
      inp.enterKeyhint = 'next';
      inp.addEventListener('input', (e) => {
        item[key] = e.target.value;
        updateLiveTotals();
      });
      wrap.append(lbl, inp);
      return wrap;
    };

    metricsGrid.append(
      makeMetric('Qty', 'qty', '1', 'numeric'),
      makeMetric('Rate', 'rate', '150', 'decimal'),
      makeMetric('Kg', 'kg', '3.00', 'decimal')
    );

    // Mode toggle + Line total
    const footerBar = document.createElement('div');
    footerBar.className = 'item-footer-bar';

    const modeSwitch = document.createElement('div');
    modeSwitch.className = 'mode-switch';
    modeSwitch.setAttribute('role', 'group');
    modeSwitch.setAttribute('aria-label', 'Calculation mode');

    const kgBtn = document.createElement('button');
    kgBtn.type = 'button';
    kgBtn.className = 'mode-btn';
    kgBtn.textContent = 'Rate × Kg';
    kgBtn.setAttribute('aria-pressed', String(item.mode === 'kg'));

    const qtyBtn = document.createElement('button');
    qtyBtn.type = 'button';
    qtyBtn.className = 'mode-btn';
    qtyBtn.textContent = 'Rate × Qty';
    qtyBtn.setAttribute('aria-pressed', String(item.mode === 'qty'));

    kgBtn.addEventListener('click', () => {
      item.mode = 'kg';
      kgBtn.setAttribute('aria-pressed', 'true');
      qtyBtn.setAttribute('aria-pressed', 'false');
      updateLiveTotals();
    });
    qtyBtn.addEventListener('click', () => {
      item.mode = 'qty';
      qtyBtn.setAttribute('aria-pressed', 'true');
      kgBtn.setAttribute('aria-pressed', 'false');
      updateLiveTotals();
    });

    modeSwitch.append(kgBtn, qtyBtn);

    const lineTotalEl = document.createElement('span');
    lineTotalEl.className = 'item-line-total';
    lineTotalEl.dataset.lineTotal = String(item.id);
    lineTotalEl.textContent = formatMoney(computeLineTotal(item), currency);

    footerBar.append(modeSwitch, lineTotalEl);

    card.append(topBar, descField, metricsGrid, footerBar);
    itemsListEl.appendChild(card);
  });
}

function resetForm() {
  invoiceForm.reset();
  submittedDateEl.value = todayISO();
  dueDateEl.value = '';
  paymentNotesEl.value = DEFAULT_NOTES;
  signNameEl.value = '';
  items = [createEmptyItem()];
  renderItemsList();
  updateLiveTotals();
}

function collectVoucherData() {
  const totals = computeTotals();
  const normalizedItems = items.map((item) => ({
    description: item.description.trim() || 'Cargo Item',
    qty: parseNum(item.qty),
    rate: parseNum(item.rate),
    kg: parseNum(item.kg),
    mode: item.mode,
    lineTotal: computeLineTotal(item),
  }));

  return {
    currency: totals.currency,
    adjSign: totals.adjSign,
    customerName: customerNameEl.value.trim(),
    address: customerAddressEl.value.trim(),
    batchOrder: batchOrderEl.value.trim(),
    invoiceNo: invoiceNoEl.value.trim(),
    submittedDate: submittedDateEl.value,
    dueDate: dueDateEl.value,
    items: normalizedItems,
    notes: paymentNotesEl.value.trim(),
    signName: signNameEl.value.trim(),
    totals,
  };
}

function sanitizeFilenamePart(str) {
  return String(str || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function generateAndShowVoucher() {
  const data = collectVoucherData();
  const invPart = sanitizeFilenamePart(data.invoiceNo) || sanitizeFilenamePart(data.customerName) || todayISO();
  latestFilename = `SK-Invoice-${invPart}.png`;

  const { blob, dataUrl } = await renderVoucherToCanvas(voucherCanvas, data);
  latestVoucherBlob = blob;
  latestVoucherDataUrl = dataUrl;

  voucherPreviewImg.src = dataUrl;
  printVoucherImg.src = dataUrl;

  formView.hidden = true;
  previewView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// =========================================================
// EVENT LISTENERS
// =========================================================
invoiceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await generateAndShowVoucher();
});

invoiceForm.addEventListener('change', (e) => {
  if (e.target.name === 'currency' || e.target.name === 'adjSign') {
    updateLiveTotals();
  }
});

[adjustmentsEl, exchangeRateEl, doorToDoorEl].forEach((el) => {
  el.addEventListener('input', updateLiveTotals);
});

addItemBtn.addEventListener('click', () => {
  const newItem = createEmptyItem();
  items.push(newItem);
  renderItemsList();
  updateLiveTotals();
  const newInput = document.getElementById(`item-desc-${newItem.id}`);
  if (newInput) newInput.focus();
});

resetBtn.addEventListener('click', () => {
  resetForm();
  previewView.hidden = true;
  formView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  showToast('Form cleared');
});

backToEditBtn.addEventListener('click', () => {
  previewView.hidden = true;
  formView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
});

newVoucherBtn.addEventListener('click', () => {
  resetForm();
  previewView.hidden = true;
  formView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  showToast('Ready for a new voucher');
});

// Share Voucher (Native Web Share API with PNG File)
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

  // Fallback: save PNG directly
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

// Save PNG
saveBtn.addEventListener('click', () => {
  triggerDownload();
  showToast(`Saved ${latestFilename}`);
});

// Copy Image to Clipboard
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

// Print / Save PDF
printBtn.addEventListener('click', () => {
  window.print();
});

// =========================================================
// PWA INSTALL PROMPT (iOS, Android, Windows) & SERVICE WORKER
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
  if (!isStandalone()) {
    installBtn.hidden = false;
  }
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

closeInstallDialog.addEventListener('click', () => {
  installDialog.close();
});

installDialog.addEventListener('click', (e) => {
  if (e.target === installDialog) installDialog.close();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Initialize fresh stateless form on load
resetForm();
