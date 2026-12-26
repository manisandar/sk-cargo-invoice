/**
 * High-DPI Canvas Voucher Renderer for SK Cargo Invoice Voucher.
 * Styled after SK-Voucher-P-0078 (white & navy printed voucher)
 * with full Myanmar Unicode shaping via native browser Canvas 2D.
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
const FONT_SANS = '"Plus Jakarta Sans", "Noto Sans Myanmar", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MYANMAR = '"Noto Sans Myanmar", "Plus Jakarta Sans", sans-serif';

let cachedLogo = null;

function loadLogoImage(src = './assets/sk-cargo-logo.png') {
  if (cachedLogo) return Promise.resolve(cachedLogo);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      cachedLogo = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function formatMoney(value, currency) {
  const num = Number.isFinite(value) ? value : 0;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency === 'MMK' ? `${formatted} Ks` : `฿${formatted}`;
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
        // Handle long unbroken strings (e.g. Myanmar text without spaces)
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

  // Value text
  ctx.font = `600 22px ${FONT_SANS}`;
  ctx.fillStyle = NAVY_DARK;
  const displayVal = value && String(value).trim() ? String(value).trim() : '—';
  ctx.fillText(displayVal, lineStart + 10, y - 2, lineEnd - lineStart - 16);

  // Dotted underline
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
  const logo = await loadLogoImage();

  const W = 1200;
  const PAD = 54;
  const CONTENT_W = W - PAD * 2; // 1092

  // Pre-measure item rows so canvas height expands cleanly if there are many items
  const ctxMeasure = canvas.getContext('2d');
  ctxMeasure.font = `600 22px ${FONT_SANS}`;
  const descColW = 420;
  const measuredItems = data.items.map((item, idx) => {
    const lines = wrapText(ctxMeasure, item.description || `Item ${idx + 1}`, descColW - 28);
    const rowH = Math.max(66, lines.length * 32 + 28);
    return { ...item, lines, rowH };
  });

  const itemsTotalH = measuredItems.reduce((sum, r) => sum + r.rowH, 0);
  const tableBodyH = Math.max(460, itemsTotalH + 24);

  // Summary rows count
  const summaryRows = [
    { label: 'Subtotal', value: formatMoney(data.totals.subtotal, data.currency) },
  ];
  if (data.totals.adjustments > 0) {
    summaryRows.push({
      label: 'Adjustments',
      value: `${data.adjSign === '+' ? '+' : '−'} ${formatMoney(data.totals.adjustments, data.currency)}`,
    });
  }
  if (data.totals.exchangeRate > 0) {
    summaryRows.push({
      label: 'Exchange Rate',
      value: `× ${data.totals.exchangeRate.toLocaleString('en-US', { maximumFractionDigits: 4 })}`,
    });
  }
  if (data.totals.doorToDoor > 0) {
    summaryRows.push({
      label: 'Door to Door',
      value: `+ ${formatMoney(data.totals.doorToDoor, data.currency)}`,
    });
  }

  const summaryBlockH = Math.max(196, summaryRows.length * 38 + 88);
  const H = Math.max(1680, 465 + tableBodyH + 74 + summaryBlockH + 285);

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. Crisp white paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Subtle outer sheet border (matching Image 1)
  ctx.strokeStyle = '#d7e3f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // 2. HEADER (from Image 1)
  if (logo) {
    // Draw logo cleanly on top-left (cropped padding from 500x500 PNG)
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

  // Thin horizontal divider
  ctx.strokeStyle = '#c8dced';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 204);
  ctx.lineTo(W - PAD, 204);
  ctx.stroke();

  // 3. VOUCHER TITLE
  ctx.font = `800 27px ${FONT_SANS}`;
  ctx.fillStyle = NAVY;
  ctx.textAlign = 'center';
  ctx.fillText('INVOICE VOUCHER', W / 2, 252);

  // 4. META FIELDS (Left: Customer Name, Address, Batch Order | Right: Invoice No., Submitted on, Due Date)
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

  // 5. ITEMS TABLE
  const tableTop = 446;
  const headerH = 58;
  const tableBottom = tableTop + headerH + tableBodyH;

  // Column x boundaries (sum = 1092)
  // Sr: 68 | Description: 420 | Qty: 96 | Rate: 164 | Kg: 120 | Total Price: 224
  const colWidths = [68, 420, 96, 164, 120, 224];
  const colX = [PAD];
  for (const cw of colWidths) {
    colX.push(colX[colX.length - 1] + cw);
  }

  // Table header fill
  ctx.fillStyle = NAVY;
  ctx.fillRect(PAD, tableTop, CONTENT_W, headerH);

  // Watermark inside table body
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

  // Header labels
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

  // Table vertical lines (header)
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < colX.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(colX[i], tableTop);
    ctx.lineTo(colX[i], tableTop + headerH);
    ctx.stroke();
  }

  // Table vertical lines (body)
  ctx.strokeStyle = '#9bb2cc';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < colX.length - 1; i++) {
    ctx.beginPath();
    ctx.moveTo(colX[i], tableTop + headerH);
    ctx.lineTo(colX[i], tableBottom);
    ctx.stroke();
  }

  // Draw item rows
  let rowY = tableTop + headerH;
  measuredItems.forEach((item, idx) => {
    const midY = rowY + 33;

    // Row separator line
    ctx.strokeStyle = '#dbe5f0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(PAD, rowY + item.rowH);
    ctx.lineTo(PAD + CONTENT_W, rowY + item.rowH);
    ctx.stroke();

    // Sr
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `600 21px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    ctx.fillText(`${idx + 1}.`, colX[0] + colWidths[0] / 2, midY);

    // Description (wrapped Myanmar + English)
    ctx.textAlign = 'left';
    ctx.font = `600 22px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    item.lines.forEach((line, lIdx) => {
      ctx.fillText(line, colX[1] + 16, rowY + 32 + lIdx * 32);
    });

    // Qty
    ctx.textAlign = 'center';
    ctx.font = `700 21px ${FONT_SANS}`;
    ctx.fillStyle = NAVY_DARK;
    ctx.fillText(item.qty > 0 ? String(item.qty) : '—', colX[2] + colWidths[2] / 2, midY);

    // Rate
    ctx.textAlign = 'right';
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    ctx.fillText(formatMoney(item.rate, data.currency), colX[3] + colWidths[3] - 14, midY);

    // Kg
    ctx.textAlign = 'right';
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.fillStyle = TEXT_DARK;
    const kgText = item.kg > 0 ? item.kg.toFixed(2) : '—';
    ctx.fillText(kgText, colX[4] + colWidths[4] - 14, midY);

    // Line Total
    ctx.textAlign = 'right';
    ctx.font = `700 21px ${FONT_SANS}`;
    ctx.fillStyle = NAVY_DARK;
    ctx.fillText(formatMoney(item.lineTotal, data.currency), colX[5] + colWidths[5] - 14, midY);

    rowY += item.rowH;
  });

  // Table outer crisp navy border
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PAD, tableTop, CONTENT_W, tableBottom - tableTop);

  // 6. PAYMENT NOTES & SUMMARY TOTALS ROW
  const summaryTop = tableBottom + 24;
  const notesW = 550;
  const totalsX = PAD + notesW + 28;
  const totalsW = CONTENT_W - notesW - 28;

  // Left: Payment Notes Card (if non-empty)
  if (data.notes && data.notes.trim()) {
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
    const noteLines = wrapText(ctx, data.notes, notesW - 44);
    noteLines.slice(0, 4).forEach((line, i) => {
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

  let sy = summaryTop + 32;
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

  // Final Total Highlight Strip inside bottom of Totals Card
  const totalBarH = 56;
  const totalBarY = summaryTop + summaryBlockH - totalBarH;
  ctx.beginPath();
  ctx.roundRect(totalsX, totalBarY, totalsW, totalBarH, [0, 0, 12, 12]);
  ctx.fillStyle = NAVY;
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.font = `800 23px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TOTAL', totalsX + 22, totalBarY + totalBarH / 2 + 1);

  ctx.textAlign = 'right';
  ctx.font = `800 26px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(formatMoney(data.totals.finalTotal, data.currency), totalsX + totalsW - 22, totalBarY + totalBarH / 2 + 1);
  ctx.restore();

  // 7. FOOTER (Exact Image 1 Style: 5-point Myanmar Terms + Received by / Sign box)
  const footerTop = summaryTop + summaryBlockH + 26;
  const footerH = 224;
  const termsW = 742;
  const signX = PAD + termsW + 24;
  const signW = CONTENT_W - termsW - 24;

  // Left: Myanmar Terms Box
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

  // Right: Received by / Sign Box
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
  }

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(signX + 86, signLineY + 6);
  ctx.lineTo(signX + signW - 24, signLineY + 6);
  ctx.stroke();
  ctx.restore();

  // Bottom Navy Accent Bar (matching Image 1)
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
