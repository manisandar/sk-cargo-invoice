import { DEFAULT_SIGNATURE_DATA_URL } from './default-signature-data.js';

/**
 * High-DPI Canvas Voucher Renderer for SK Cargo Invoice Voucher.
 * - Line items & Subtotal are always in THB (฿).
 * - Door to Door is always in MMK (Ks).
 * - Without Exchange Rate: Discount is in THB (฿); TOTAL shows THB on line 1 and Door to Door MMK on line 2 (if > 0).
 * - With Exchange Rate: Final TOTAL is in MMK (Ks) with Door to Door and Discount calculated together.
 */

const TERMS_MYANMAR = [
  'မှတ်ချက် (၁) တရားမဝင် တားမြစ်ပစ္စည်းများ မသယ်ဆောင်ပါ။',
  '          (၂) ရန်သူမျိုး ငါးပါးကြောင့် ထိခိုက်ပျက်စီးမှုကို တာဝန်မယူပါ။',
  '          (၃) လမ်းခရီး အခြေအနေအမျိုးမျိုး၊ အခက်အခဲများကြောင့် ကုန်ပစ္စည်းများ',
  '              ထိခိုက်ပျက်စီးပါက တန်ဆာခ (၃)ဆသာ ပေးလျော်ပါမည်။',
  '          (၄) ပေးပို့သည့် ကုန်ပစ္စည်းကို ပြောဆိုပေးရပါမည်။',
  '          (၅) သက်ဆိုင်ရာ ဌာနမှ ဖွင့်ဖောက်စစ်ဆေးစဉ် ပျက်စီးဆုံးရှုံးခဲ့ပါက တာဝန်မယူပါ။',
];

const NAVY = '#184073';
const NAVY_DARK = '#113059';
const LIGHT_BLUE_BG = '#eef5fc';
const LIGHT_BLUE_BORDER = '#c6daee';
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#475569';
const ACCENT_RED = '#b91c1c';
const FONT_SANS = '"Inter", "Noto Sans Myanmar", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MYANMAR = '"Noto Sans Myanmar", "Inter", sans-serif';

let cachedLogo = null;
let cachedSignature = null;

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function loadLogoImage(src = './assets/sk-cargo-logo.png') {
  if (cachedLogo) return Promise.resolve(cachedLogo);
  return loadImage(src).then((img) => {
    cachedLogo = img;
    return img;
  });
}

function loadSignatureImage(src = DEFAULT_SIGNATURE_DATA_URL) {
  if (cachedSignature) return Promise.resolve(cachedSignature);
  return loadImage(src).then((img) => {
    cachedSignature = img;
    return img;
  });
}

export function formatTHB(value) {
  const num = Number.isFinite(value) ? value : 0;
  return `฿${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatMMK(value) {
  const num = Number.isFinite(value) ? value : 0;
  return `${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} Ks`;
}

export function formatDisplayDate(isoDate) {
  if (!isoDate) return '—';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapText(ctx, text, maxWidth) {
  const safeText = String(text || '').trim();
  if (!safeText) return ['—'];
  const paragraphs = safeText.split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : ['—'];
}

function drawDottedField(ctx, label, value, x, y, labelWidth, totalWidth) {
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `700 21px ${FONT_SANS}`;
  ctx.fillStyle = TEXT_DARK;
  ctx.fillText(label, x, y);

  const lineStart = x + labelWidth;
  const lineEnd = x + totalWidth;

  ctx.font = `600 22px ${FONT_SANS}`;
  ctx.fillStyle = NAVY_DARK;
  const displayVal = value && String(value).trim() ? String(value).trim() : '—';
  ctx.fillText(displayVal, lineStart + 10, y - 2, lineEnd - lineStart - 16);

  ctx.save();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(lineStart, y + 6);
  ctx.lineTo(lineEnd, y + 6);
  ctx.stroke();
  ctx.restore();
}

export async function renderVoucherToCanvas(canvas, data) {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  const [logo, defaultSignature] = await Promise.all([
    loadLogoImage(),
    loadSignatureImage(),
  ]);

  const W = 1200;
  const PAD = 54;
  const CONTENT_W = W - PAD * 2; // 1092

  const ctxMeasure = canvas.getContext('2d');
  ctxMeasure.font = `600 22px ${FONT_SANS}`;
  const descColW = 420;
  const measuredItems = data.items.map((item, idx) => {
    const lines = wrapText(ctxMeasure, item.description || `Item ${idx + 1}`, descColW - 28);
    const rowH = Math.max(66, lines.length * 32 + 28);
    return { ...item, lines, rowH };
  });

  const itemsTotalH = measuredItems.reduce((sum, r) => sum + r.rowH, 0);
  const tableBodyH = Math.max(450, itemsTotalH + 24);

  const t = data.totals;
  const summaryRows = [
    { label: 'Subtotal', value: formatTHB(t.subtotalTHB) },
  ];
  if (t.hasExchange) {
    summaryRows.push({
      label: 'Exchange Rate',
      value: `× ${t.exchangeRate.toLocaleString('en-US', { maximumFractionDigits: 4 })}`,
    });
    summaryRows.push({
      label: 'Subtotal (MMK)',
      value: formatMMK(t.convertedMMK),
    });
  }
  if (t.doorToDoorMMK > 0) {
    summaryRows.push({
      label: 'Door to Door',
      value: `+ ${formatMMK(t.doorToDoorMMK)}`,
    });
  }
  if (t.discount > 0) {
    summaryRows.push({
      label: 'Discount',
      value: t.hasExchange ? `− ${formatMMK(t.discount)}` : `− ${formatTHB(t.discount)}`,
    });
  }

  const notesW = 550;
  ctxMeasure.font = `700 22px ${FONT_SANS}`;
  const noteLines = data.notes && data.notes.trim()
    ? wrapText(ctxMeasure, data.notes, notesW - 44)
    : [];
  const notesNeededH = noteLines.length > 0 ? 56 + noteLines.length * 32 + 22 : 0;

  const hasSecondTotalLine = !t.hasExchange && t.doorToDoorMMK > 0;
  const totalBarH = hasSecondTotalLine ? 84 : 58;
  const summaryBlockH = Math.max(196, summaryRows.length * 38 + totalBarH + 34, notesNeededH);
  const H = Math.max(1680, 465 + tableBodyH + 74 + summaryBlockH + 285);

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. Crisp white paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#d7e3f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // 2. HEADER
  if (logo) {
    ctx.drawImage(logo, 55, 85, 390, 315, PAD - 4, 28, 250, 198);
  }

  const headerTextCenterX = 720;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `800 40px ${FONT_SANS}`;
  ctx.fillStyle = NAVY;
  ctx.fillText('SK Logistics & Trading Co.,Ltd', headerTextCenterX, 100);

  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillStyle = '#1e293b';
  ctx.fillText('Yangon Ph - 09799810999   |   Thai Ph - 0948160290 , 0926391618', headerTextCenterX, 142);

  ctx.strokeStyle = '#c8dced';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 204);
  ctx.lineTo(W - PAD, 204);
  ctx.stroke();

  // 3. TITLE
  ctx.font = `800 27px ${FONT_SANS}`;
  ctx.fillStyle = NAVY;
  ctx.textAlign = 'center';
  ctx.fillText('INVOICE VOUCHER', W / 2, 252);

  // 4. META FIELDS
  const leftX = PAD;
  const leftW = 585;
  const rightX = 678;
  const rightW = W - PAD - rightX;

  drawDottedField(ctx, 'Customer Name', data.customerName, leftX, 306, 175, leftW);
  drawDottedField(ctx, 'Address', data.address, leftX, 356, 175, leftW);
  drawDottedField(ctx, 'Batch Order', data.batchOrder, leftX, 406, 175, leftW);

  drawDottedField(ctx, 'Invoice No.', data.invoiceNo, rightX, 306, 152, rightW);
  drawDottedField(ctx, 'Submitted on', formatDisplayDate(data.submittedDate), rightX, 356, 152, rightW);
  drawDottedField(ctx, 'Due Date', formatDisplayDate(data.dueDate), rightX, 406, 152, rightW);

  // 5. ITEMS TABLE (Always THB)
  const tableTop = 446;
  const headerH = 58;
  const tableBottom = tableTop + headerH + tableBodyH;

  const colWidths = [68, 420, 96, 164, 120, 224];
  const colX = [PAD];
  for (const cw of colWidths) {
    colX.push(colX[colX.length - 1] + cw);
  }

  ctx.fillStyle = NAVY;
  ctx.fillRect(PAD, tableTop, CONTENT_W, headerH);

  // Watermark
  if (logo) {
    ctx.save();
    ctx.globalAlpha = 0.085;
    const wmW = 460;
    const wmH = 370;
    ctx.drawImage(
      logo,
      55,
      85,
      390,
      315,
      PAD + (CONTENT_W - wmW) / 2,
      tableTop + headerH + (tableBodyH - wmH) / 2,
      wmW,
      wmH
    );
    ctx.restore();
  }

  const headers = ['Sr', 'Description (Items)', 'Qty', 'Rate', 'Kg', 'Total Price'];
  const headerAligns = ['center', 'left', 'center', 'right', 'right', 'right'];
  ctx.font = `700 20px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';

  headers.forEach((h, i) => {
    ctx.textAlign = headerAligns[i];
    const xPos =
      headerAligns[i] === 'center'
        ? colX[i] + colWidths[i] / 2
        : headerAligns[i] === 'left'
          ? colX[i] + 16
          : colX[i + 1] - 16;
    ctx.fillText(h, xPos, tableTop + headerH / 2 + 1);
  });

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < colX.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(colX[i], tableTop);
    ctx.lineTo(colX[i], tableTop + headerH);
    ctx.stroke();
  }

  ctx.strokeStyle = '#9bb2cc';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < colX.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(colX[i], tableTop + headerH);
    ctx.lineTo(colX[i], tableBottom);
    ctx.stroke();
  }

  let rowY = tableTop + headerH;
  measuredItems.forEach((item, idx) => {
    const midY = rowY + 33;

    ctx.strokeStyle = '#dbe5f0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(PAD, rowY + item.rowH);
    ctx.lineTo(PAD + CONTENT_W, rowY + item.rowH);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `600 21px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    ctx.fillText(`${idx + 1}.`, colX[0] + colWidths[0] / 2, midY);

    ctx.textAlign = 'left';
    ctx.font = `600 22px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    item.lines.forEach((line, lIdx) => {
      ctx.fillText(line, colX[1] + 16, rowY + 32 + lIdx * 32);
    });

    ctx.textAlign = 'center';
    ctx.font = `700 21px ${FONT_SANS}`;
    ctx.fillStyle = NAVY_DARK;
    ctx.fillText(item.qty > 0 ? String(item.qty) : '—', colX[2] + colWidths[2] / 2, midY);

    ctx.textAlign = 'right';
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    ctx.fillText(formatTHB(item.rate), colX[3] + colWidths[3] - 14, midY);

    ctx.textAlign = 'right';
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    const kgText = item.kg > 0 ? item.kg.toFixed(2) : '—';
    ctx.fillText(kgText, colX[4] + colWidths[4] - 14, midY);

    ctx.textAlign = 'right';
    ctx.font = `700 21px ${FONT_SANS}`;
    ctx.fillStyle = NAVY_DARK;
    ctx.fillText(formatTHB(item.lineTotal), colX[5] + colWidths[5] - 14, midY);

    rowY += item.rowH;
  });

  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PAD, tableTop, CONTENT_W, tableBottom - tableTop);

  // 6. PAYMENT NOTES & SUMMARY TOTALS ROW
  const summaryTop = tableBottom + 24;
  const totalsX = PAD + notesW + 28;
  const totalsW = CONTENT_W - notesW - 28;

  if (noteLines.length > 0) {
    ctx.save();
    drawRoundedRect(ctx, PAD, summaryTop, notesW, summaryBlockH, 14);
    ctx.fillStyle = '#fff8f8';
    ctx.fill();
    ctx.strokeStyle = '#f1cccc';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 20px ${FONT_SANS}`;
    ctx.fillStyle = ACCENT_RED;
    ctx.fillText('Payment Notes:', PAD + 22, summaryTop + 20);

    ctx.font = `700 22px ${FONT_SANS}`;
    ctx.fillStyle = '#7f1d1d';
    noteLines.forEach((line, i) => {
      ctx.fillText(line, PAD + 22, summaryTop + 56 + i * 32);
    });
    ctx.restore();
  }

  // Right: Totals Summary Card
  ctx.save();
  drawRoundedRect(ctx, totalsX, summaryTop, totalsW, summaryBlockH, 14);
  ctx.fillStyle = LIGHT_BLUE_BG;
  ctx.fill();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 2;
  ctx.stroke();

  let sy = summaryTop + 30;
  ctx.textBaseline = 'middle';
  for (const row of summaryRows) {
    ctx.textAlign = 'left';
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_MUTED;
    ctx.fillText(row.label, totalsX + 22, sy);

    ctx.textAlign = 'right';
    ctx.font = `700 21px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    ctx.fillText(row.value, totalsX + totalsW - 22, sy);
    sy += 36;
  }

  // Final TOTAL Highlight Strip (1 line for MMK or THB-only; 2 lines when THB + Door to Door MMK)
  const totalBarY = summaryTop + summaryBlockH - totalBarH;
  ctx.beginPath();
  ctx.roundRect(totalsX, totalBarY, totalsW, totalBarH, [0, 0, 12, 12]);
  ctx.fillStyle = NAVY;
  ctx.fill();

  if (hasSecondTotalLine) {
    ctx.textAlign = 'left';
    ctx.font = `800 23px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('TOTAL', totalsX + 22, totalBarY + totalBarH / 2);

    ctx.textAlign = 'right';
    ctx.font = `800 25px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(formatTHB(t.finalTHB), totalsX + totalsW - 22, totalBarY + 28);

    ctx.font = `700 21px ${FONT_SANS}`;
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(`+ ${formatMMK(t.doorToDoorMMK)}`, totalsX + totalsW - 22, totalBarY + 60);
  } else {
    ctx.textAlign = 'left';
    ctx.font = `800 23px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('TOTAL', totalsX + 22, totalBarY + totalBarH / 2 + 1);

    ctx.textAlign = 'right';
    ctx.font = `800 26px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    const finalText = t.hasExchange ? formatMMK(t.finalMMK) : formatTHB(t.finalTHB);
    ctx.fillText(finalText, totalsX + totalsW - 22, totalBarY + totalBarH / 2 + 1);
  }
  ctx.restore();

  // 7. FOOTER (5-point Myanmar Terms + Received by / Sign)
  const footerTop = summaryTop + summaryBlockH + 26;
  const footerH = 224;
  const termsW = 742;
  const signX = PAD + termsW + 24;
  const signW = CONTENT_W - termsW - 24;

  ctx.save();
  drawRoundedRect(ctx, PAD, footerTop, termsW, footerH, 16);
  ctx.fillStyle = LIGHT_BLUE_BG;
  ctx.fill();
  ctx.strokeStyle = LIGHT_BLUE_BORDER;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 18.5px ${FONT_MYANMAR}`;
  ctx.fillStyle = TEXT_DARK;

  let ty = footerTop + 22;
  for (const line of TERMS_MYANMAR) {
    ctx.fillText(line, PAD + 22, ty);
    ty += 31;
  }
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, signX, footerTop, signW, footerH, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillStyle = NAVY;
  ctx.fillText('Received by', signX + signW / 2, footerTop + 44);

  const signLineY = footerTop + 152;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 21px ${FONT_SANS}`;
  ctx.fillStyle = TEXT_DARK;
  ctx.fillText('Sign:', signX + 24, signLineY);

  if (data.signName && data.signName.trim()) {
    ctx.textAlign = 'center';
    ctx.font = `700 24px ${FONT_SANS}`;
    ctx.fillStyle = NAVY_DARK;
    ctx.fillText(data.signName.trim(), signX + 90 + (signW - 114) / 2, signLineY - 6, signW - 120);
  } else if (defaultSignature) {
    const slotW = signW - 118;
    const maxH = 122;
    const scale = Math.min(slotW / defaultSignature.width, maxH / defaultSignature.height);
    const drawW = defaultSignature.width * scale;
    const drawH = defaultSignature.height * scale;
    const drawX = signX + 88 + (slotW - drawW) / 2;
    const drawY = signLineY + 24 - drawH;
    ctx.drawImage(defaultSignature, drawX, drawY, drawW, drawH);
  }

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(signX + 86, signLineY + 6);
  ctx.lineTo(signX + signW - 24, signLineY + 6);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = NAVY;
  ctx.fillRect(0, H - 16, W, 16);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve({
        blob,
        dataUrl: canvas.toDataURL('image/png'),
      });
    }, 'image/png');
  });
}
