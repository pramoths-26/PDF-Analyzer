/**
 * PDF Analyzer & Form Filler
 * Angular-style Component Architecture (Vanilla JS + PDF.js + pdf-lib)
 * Uses Anthropic Claude API for intelligent data extraction
 */

// ═══════════════════════════════════════════
//  STATE MANAGEMENT
// ═══════════════════════════════════════════
const AppState = {
  apiKey: localStorage.getItem('pdf_analyzer_api_key') || '',
  sourceFile: null,
  templateFile: null,
  sourceText: '',
  sourcePdfDoc: null,
  templatePdfDoc: null,
  currentSourcePage: 1,
  totalSourcePages: 0,
  currentTemplatePage: 1,
  totalTemplatePages: 0,
  analysisResult: null,
  outputFields: {},
  currentStep: 1,
  isAnalyzing: false,
  isGenerating: false,
  selectedTemplate: null,
};

// ═══════════════════════════════════════════
//  TEMPLATES REGISTRY
// ═══════════════════════════════════════════
const TEMPLATES = [
  {
    id: 'invoice',
    icon: '🧾',
    name: 'Invoice',
    desc: 'Vendor invoices, billing docs',
    fields: [
      { key: 'invoice_number', label: 'Invoice Number', type: 'text' },
      { key: 'invoice_date', label: 'Invoice Date', type: 'text' },
      { key: 'due_date', label: 'Due Date', type: 'text' },
      { key: 'vendor_name', label: 'Vendor Name', type: 'text' },
      { key: 'vendor_address', label: 'Vendor Address', type: 'textarea' },
      { key: 'client_name', label: 'Client Name', type: 'text' },
      { key: 'client_address', label: 'Client Address', type: 'textarea' },
      { key: 'subtotal', label: 'Subtotal', type: 'text' },
      { key: 'tax', label: 'Tax', type: 'text' },
      { key: 'total', label: 'Total Amount', type: 'text' },
      { key: 'payment_terms', label: 'Payment Terms', type: 'text' },
      { key: 'line_items', label: 'Line Items', type: 'textarea' },
    ]
  },
  {
    id: 'medical',
    icon: '🏥',
    name: 'Medical Form',
    desc: 'Patient records, prescriptions',
    fields: [
      { key: 'patient_name', label: 'Patient Name', type: 'text' },
      { key: 'date_of_birth', label: 'Date of Birth', type: 'text' },
      { key: 'patient_id', label: 'Patient ID', type: 'text' },
      { key: 'doctor_name', label: 'Doctor Name', type: 'text' },
      { key: 'visit_date', label: 'Visit Date', type: 'text' },
      { key: 'diagnosis', label: 'Diagnosis', type: 'textarea' },
      { key: 'prescription', label: 'Prescription', type: 'textarea' },
      { key: 'notes', label: 'Clinical Notes', type: 'textarea' },
    ]
  },
  {
    id: 'contract',
    icon: '📋',
    name: 'Contract',
    desc: 'Agreements, legal docs',
    fields: [
      { key: 'contract_title', label: 'Contract Title', type: 'text' },
      { key: 'party_a', label: 'Party A', type: 'text' },
      { key: 'party_b', label: 'Party B', type: 'text' },
      { key: 'effective_date', label: 'Effective Date', type: 'text' },
      { key: 'expiry_date', label: 'Expiry Date', type: 'text' },
      { key: 'contract_value', label: 'Contract Value', type: 'text' },
      { key: 'scope', label: 'Scope of Work', type: 'textarea' },
      { key: 'payment_terms', label: 'Payment Terms', type: 'text' },
      { key: 'governing_law', label: 'Governing Law', type: 'text' },
    ]
  },
  {
    id: 'resume',
    icon: '👤',
    name: 'Resume / CV',
    desc: 'Candidate profiles',
    fields: [
      { key: 'full_name', label: 'Full Name', type: 'text' },
      { key: 'email', label: 'Email', type: 'text' },
      { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'address', label: 'Address', type: 'text' },
      { key: 'summary', label: 'Professional Summary', type: 'textarea' },
      { key: 'experience', label: 'Work Experience', type: 'textarea' },
      { key: 'education', label: 'Education', type: 'textarea' },
      { key: 'skills', label: 'Key Skills', type: 'textarea' },
    ]
  },
  {
    id: 'report',
    icon: '📊',
    name: 'Report',
    desc: 'Business / financial reports',
    fields: [
      { key: 'report_title', label: 'Report Title', type: 'text' },
      { key: 'author', label: 'Author', type: 'text' },
      { key: 'report_date', label: 'Report Date', type: 'text' },
      { key: 'department', label: 'Department', type: 'text' },
      { key: 'executive_summary', label: 'Executive Summary', type: 'textarea' },
      { key: 'key_findings', label: 'Key Findings', type: 'textarea' },
      { key: 'recommendations', label: 'Recommendations', type: 'textarea' },
    ]
  },
  {
    id: 'custom',
    icon: '✏️',
    name: 'Custom',
    desc: 'Auto-detect any document',
    fields: [] // AI will generate fields
  },
];

// ═══════════════════════════════════════════
//  PDF UTILITIES
// ═══════════════════════════════════════════
const PdfUtils = {
  async readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(new Uint8Array(e.target.result));
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    });
  },

  async loadPdfJs(data) {
    const pdfjsLib = window['pdfjs-dist/build/pdf'];
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    return await pdfjsLib.getDocument({ data }).promise;
  },

  async extractText(pdfDoc) {
    let allText = '';
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str).join(' ');
      allText += `\n--- Page ${i} ---\n${pageText}`;
    }
    return allText.trim();
  },

  async renderPage(pdfDoc, pageNum, canvas, maxWidth = 500) {
    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const scale = Math.min(maxWidth / viewport.width, 2.0);
    const scaledViewport = page.getViewport({ scale });

    canvas.width = scaledViewport.width;
    canvas.height = scaledViewport.height;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1c2230';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport: scaledViewport }).promise;
  },

  formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }
};

// ═══════════════════════════════════════════
//  ANTHROPIC API SERVICE
// ═══════════════════════════════════════════
const ClaudeService = {
  async analyze(text, templateId, customFieldHint = '') {
    if (!AppState.apiKey) throw new Error('API key is required');

    const template = TEMPLATES.find(t => t.id === templateId);
    const isCustom = templateId === 'custom';

    const fieldsList = isCustom
      ? 'Identify all key fields and data points present in this document.'
      : template.fields.map(f => `- ${f.label} (key: "${f.key}")`).join('\n');

    const systemPrompt = `You are an expert document data extraction AI. Extract structured information from documents with high accuracy. Always respond with valid JSON only, no markdown, no explanations.`;

    const userPrompt = isCustom
      ? `Analyze this document and extract ALL key information. Return JSON in this format:
{
  "document_type": "detected type",
  "fields": [
    { "key": "field_key", "label": "Field Label", "value": "extracted value", "confidence": "high|medium|low" }
  ],
  "summary": "one-sentence document summary"
}

Document text:
${text}`
      : `Extract the following fields from this ${template.name} document.

Fields to extract:
${fieldsList}

Return JSON exactly like:
{
  "document_type": "${template.name}",
  "fields": [
    { "key": "field_key", "label": "Field Label", "value": "extracted value or empty string", "confidence": "high|medium|low" }
  ],
  "summary": "one-sentence summary"
}

Document text:
${text}`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': AppState.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2000,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }]
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || `API error ${response.status}`);
    }

    const data = await response.json();
    const raw = data.content[0].text;
    const clean = raw.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    return JSON.parse(clean);
  },

  async generatePdfContent(analysisResult, targetTemplate) {
    if (!AppState.apiKey) throw new Error('API key is required');

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': AppState.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1500,
        system: 'You are a document formatting assistant. Format extracted data into clean, professional document content. Return JSON only.',
        messages: [{
          role: 'user',
          content: `Format this extracted data for a ${targetTemplate} document. Clean up values, fix formatting, ensure consistency.

Input data: ${JSON.stringify(analysisResult.fields)}

Return: { "formatted_fields": [{ "key": "...", "value": "formatted value" }], "title": "document title" }`
        }]
      })
    });

    const data = await response.json();
    const raw = data.content[0].text;
    const clean = raw.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    return JSON.parse(clean);
  }
};

// ═══════════════════════════════════════════
//  PDF GENERATOR
// ═══════════════════════════════════════════
const PdfGenerator = {
  async generateFilledPdf(fields, documentType, title) {
    const { PDFDocument, rgb, StandardFonts, PageSizes } = PDFLib;

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage(PageSizes.A4);
    const { width, height } = page.getSize();

    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const colors = {
      dark: rgb(0.08, 0.10, 0.13),
      accent: rgb(0.31, 0.56, 0.97),
      gray: rgb(0.55, 0.58, 0.62),
      lightGray: rgb(0.87, 0.89, 0.92),
      white: rgb(1, 1, 1),
    };

    // Header bar
    page.drawRectangle({
      x: 0, y: height - 90,
      width, height: 90,
      color: colors.dark,
    });

    // Accent stripe
    page.drawRectangle({
      x: 0, y: height - 94,
      width, height: 4,
      color: colors.accent,
    });

    // Title
    const docTitle = title || documentType.toUpperCase();
    page.drawText(docTitle, {
      x: 40, y: height - 50,
      font: fontBold, size: 22,
      color: colors.white,
    });

    // Subtitle
    page.drawText(`Generated by PDF Analyzer  •  ${new Date().toLocaleDateString('en-GB', { year:'numeric', month:'long', day:'numeric' })}`, {
      x: 40, y: height - 72,
      font: fontRegular, size: 9,
      color: rgb(0.6, 0.65, 0.72),
    });

    // Document type badge position
    const badgeText = documentType.toUpperCase();
    const badgeW = fontBold.widthOfTextAtSize(badgeText, 9) + 20;
    page.drawRectangle({
      x: width - badgeW - 30, y: height - 68,
      width: badgeW, height: 20,
      color: colors.accent,
      borderRadius: 3,
    });
    page.drawText(badgeText, {
      x: width - badgeW - 20, y: height - 61,
      font: fontBold, size: 9,
      color: colors.white,
    });

    // Body area
    let yPos = height - 130;
    const leftMargin = 40;
    const rightMargin = width - 40;
    const colWidth = (rightMargin - leftMargin - 20) / 2;

    // Group fields into short (one-liners) and long (multi-line)
    const shortFields = fields.filter(f => !f.value || f.value.length <= 60);
    const longFields = fields.filter(f => f.value && f.value.length > 60);

    // Two-column layout for short fields
    let col = 0;
    const colXs = [leftMargin, leftMargin + colWidth + 20];

    for (const field of shortFields) {
      if (yPos < 100) {
        // Add new page if needed
        break;
      }

      const x = colXs[col % 2];
      const boxWidth = colWidth;

      // Label
      page.drawText((field.label || field.key).toUpperCase(), {
        x, y: yPos,
        font: fontBold, size: 7.5,
        color: colors.gray,
      });

      // Field box
      page.drawRectangle({
        x, y: yPos - 22,
        width: boxWidth, height: 20,
        color: rgb(0.95, 0.96, 0.97),
      });

      // Value
      const val = field.value || '—';
      const maxChars = Math.floor(boxWidth / 6);
      const displayVal = val.length > maxChars ? val.substring(0, maxChars - 3) + '...' : val;
      page.drawText(displayVal, {
        x: x + 8, y: yPos - 14,
        font: fontRegular, size: 10,
        color: colors.dark,
      });

      col++;
      if (col % 2 === 0) yPos -= 42;
    }

    if (col % 2 !== 0) yPos -= 42;
    yPos -= 10;

    // Long fields (full width)
    for (const field of longFields) {
      if (yPos < 80) break;

      page.drawText((field.label || field.key).toUpperCase(), {
        x: leftMargin, y: yPos,
        font: fontBold, size: 7.5,
        color: colors.gray,
      });
      yPos -= 4;

      // Word wrap
      const words = (field.value || '').split(' ');
      const lineMaxWidth = rightMargin - leftMargin - 16;
      const lineHeight = 14;
      let lines = [];
      let currentLine = '';

      for (const word of words) {
        const testLine = currentLine ? currentLine + ' ' + word : word;
        if (fontRegular.widthOfTextAtSize(testLine, 10) < lineMaxWidth) {
          currentLine = testLine;
        } else {
          if (currentLine) lines.push(currentLine);
          currentLine = word;
        }
      }
      if (currentLine) lines.push(currentLine);

      const boxH = Math.max(lines.length * lineHeight + 14, 30);
      page.drawRectangle({
        x: leftMargin, y: yPos - boxH,
        width: rightMargin - leftMargin, height: boxH,
        color: rgb(0.95, 0.96, 0.97),
      });

      for (let li = 0; li < lines.length; li++) {
        if (yPos < 85) break;
        page.drawText(lines[li], {
          x: leftMargin + 8, y: yPos - 14 - (li * lineHeight),
          font: fontRegular, size: 10,
          color: colors.dark,
        });
      }

      yPos -= boxH + 16;
    }

    // Footer
    page.drawRectangle({
      x: 0, y: 0,
      width, height: 40,
      color: rgb(0.11, 0.14, 0.18),
    });

    page.drawText('PDF Analyzer  •  Powered by Claude AI  •  Data extracted automatically — please verify before use', {
      x: 40, y: 15,
      font: fontRegular, size: 8,
      color: rgb(0.45, 0.5, 0.58),
    });

    page.drawText(`Page 1`, {
      x: width - 70, y: 15,
      font: fontRegular, size: 8,
      color: rgb(0.45, 0.5, 0.58),
    });

    // Page border accent
    page.drawLine({
      start: { x: 0, y: 40 },
      end: { x: width, y: 40 },
      thickness: 2,
      color: colors.accent,
      opacity: 0.3,
    });

    return await pdfDoc.save();
  },

  async fillExistingPdf(pdfBytes, fields) {
    const { PDFDocument } = PDFLib;
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const form = pdfDoc.getForm();
    const fieldObjects = form.getFields();

    let filled = 0;
    for (const formField of fieldObjects) {
      const fieldName = formField.getName().toLowerCase().replace(/[^a-z0-9]/g, '_');
      const match = fields.find(f =>
        f.key.includes(fieldName) ||
        fieldName.includes(f.key) ||
        formField.getName().toLowerCase().includes(f.label?.toLowerCase() || '')
      );

      if (match && match.value) {
        try {
          if (formField.constructor.name === 'PDFTextField') {
            formField.setText(match.value);
            filled++;
          } else if (formField.constructor.name === 'PDFCheckBox') {
            const isChecked = ['yes','true','1','x','✓'].includes(match.value.toLowerCase());
            if (isChecked) formField.check();
            else formField.uncheck();
            filled++;
          }
        } catch (e) { /* skip incompatible fields */ }
      }
    }

    return { bytes: await pdfDoc.save(), filledCount: filled, totalFields: fieldObjects.length };
  },

  downloadPdf(bytes, filename) {
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
};

// ═══════════════════════════════════════════
//  UI COMPONENTS
// ═══════════════════════════════════════════
const UI = {
  showToast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toast-container');
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s, transform 0.3s';
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  setStep(step) {
    AppState.currentStep = step;
    document.querySelectorAll('.step-pill').forEach((el, i) => {
      el.classList.remove('active', 'done');
      if (i + 1 < step) el.classList.add('done');
      if (i + 1 === step) el.classList.add('active');
    });
  },

  updateProgress(pct, label = '') {
    const bar = document.getElementById('progress-bar');
    const text = document.getElementById('progress-text');
    if (bar) bar.style.width = pct + '%';
    if (text && label) text.textContent = label;
  },

  renderSourceFileInfo(file) {
    const chip = document.getElementById('source-file-chip');
    chip.style.display = 'flex';
    chip.innerHTML = `
      <span class="file-icon">📄</span>
      <span class="file-name">${file.name}</span>
      <span class="file-size">${PdfUtils.formatBytes(file.size)}</span>
      <button class="btn btn-secondary" style="padding:4px 10px;font-size:11px" onclick="clearSourceFile()">✕ Clear</button>
    `;
  },

  renderTemplateFileInfo(file) {
    const chip = document.getElementById('template-file-chip');
    chip.style.display = 'flex';
    chip.innerHTML = `
      <span class="file-icon">📋</span>
      <span class="file-name">${file.name}</span>
      <span class="file-size">${PdfUtils.formatBytes(file.size)}</span>
      <button class="btn btn-secondary" style="padding:4px 10px;font-size:11px" onclick="clearTemplateFile()">✕ Clear</button>
    `;
  },

  renderAnalysisResults(result) {
    const container = document.getElementById('analysis-results');
    if (!result || !result.fields) {
      container.innerHTML = '<p class="text-muted">No results yet.</p>';
      return;
    }

    AppState.analysisResult = result;

    // Populate output fields map
    AppState.outputFields = {};
    result.fields.forEach(f => { AppState.outputFields[f.key] = f.value || ''; });

    const confClass = c => c === 'high' ? 'conf-high' : c === 'medium' ? 'conf-med' : 'conf-low';
    const confLabel = c => c === 'high' ? '✓ High' : c === 'medium' ? '~ Med' : '? Low';

    container.innerHTML = `
      <div class="stats-row">
        <div class="stat-chip">📊 <strong>${result.fields.length}</strong> fields extracted</div>
        <div class="stat-chip">🏷️ <strong>${result.document_type || 'Document'}</strong></div>
        <div class="stat-chip">✅ <strong>${result.fields.filter(f => f.confidence === 'high').length}</strong> high-confidence</div>
      </div>
      ${result.summary ? `<p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;padding:10px 14px;background:var(--bg-elevated);border-radius:var(--radius-sm);border-left:3px solid var(--accent)">${result.summary}</p>` : ''}
      <div class="analysis-section">
        ${result.fields.map(field => `
          <div class="analysis-field">
            <div class="field-label">
              ${field.label || field.key}
              <span class="field-confidence ${confClass(field.confidence)}">${confLabel(field.confidence)}</span>
            </div>
            <div class="field-value editable">
              <input type="text" value="${(field.value || '').replace(/"/g, '&quot;')}"
                onchange="updateField('${field.key}', this.value)"
                placeholder="Not found — type manually"
                style="min-height:28px" />
            </div>
          </div>
        `).join('')}
      </div>
    `;
  },

  renderOutputForm(result) {
    const container = document.getElementById('output-form');
    if (!result || !result.fields) {
      container.innerHTML = '<p class="text-muted">Run analysis first.</p>';
      return;
    }

    container.innerHTML = `
      <p style="font-size:12px;color:var(--text-muted);margin-bottom:16px">✏️ Fields below are pre-filled by AI. Edit as needed before generating.</p>
      <div class="output-fields">
        ${result.fields.map(field => `
          <div class="output-field">
            <label class="output-label">${field.label || field.key}</label>
            ${field.type === 'textarea' || (field.value || '').length > 80
              ? `<textarea class="output-input ai-filled" rows="3" onchange="updateField('${field.key}', this.value)">${field.value || ''}</textarea>`
              : `<input class="output-input ai-filled" type="text" value="${(field.value || '').replace(/"/g, '&quot;')}" onchange="updateField('${field.key}', this.value)" />`
            }
          </div>
        `).join('')}
      </div>
    `;
  }
};

// ═══════════════════════════════════════════
//  EVENT HANDLERS
// ═══════════════════════════════════════════
async function handleSourceFile(file) {
  if (!file || file.type !== 'application/pdf') {
    UI.showToast('Please upload a valid PDF file.', 'error');
    return;
  }

  AppState.sourceFile = file;
  UI.renderSourceFileInfo(file);
  UI.showToast(`Loaded: ${file.name}`, 'success');

  const canvas = document.getElementById('source-canvas');
  const previewEl = document.getElementById('source-preview');
  previewEl.style.display = 'flex';

  try {
    const data = await PdfUtils.readFile(file);
    AppState.sourcePdfDoc = await PdfUtils.loadPdfJs(data);
    AppState.totalSourcePages = AppState.sourcePdfDoc.numPages;
    AppState.currentSourcePage = 1;

    document.getElementById('source-page-info').textContent =
      `Page 1 / ${AppState.totalSourcePages}`;

    await PdfUtils.renderPage(AppState.sourcePdfDoc, 1, canvas, 440);

    // Extract text
    UI.showToast('Extracting text from PDF...', 'info', 2000);
    AppState.sourceText = await PdfUtils.extractText(AppState.sourcePdfDoc);
    document.getElementById('extracted-text').textContent = AppState.sourceText || '(No text found — this may be a scanned image PDF)';
    document.getElementById('char-count').textContent = `${AppState.sourceText.length.toLocaleString()} chars, ${AppState.totalSourcePages} pages`;

    UI.setStep(2);
    document.getElementById('btn-analyze').disabled = false;
  } catch (err) {
    UI.showToast('Failed to load PDF: ' + err.message, 'error');
  }
}

async function handleTemplateFile(file) {
  if (!file || file.type !== 'application/pdf') {
    UI.showToast('Please upload a valid PDF file.', 'error');
    return;
  }

  AppState.templateFile = file;
  UI.renderTemplateFileInfo(file);
  UI.showToast(`Template loaded: ${file.name}`, 'success');

  const canvas = document.getElementById('template-canvas');
  const previewEl = document.getElementById('template-preview');
  previewEl.style.display = 'flex';

  try {
    const data = await PdfUtils.readFile(file);
    AppState.templatePdfDoc = await PdfUtils.loadPdfJs(data);
    AppState.totalTemplatePages = AppState.templatePdfDoc.numPages;
    AppState.currentTemplatePage = 1;

    document.getElementById('template-page-info').textContent =
      `Page 1 / ${AppState.totalTemplatePages}`;

    await PdfUtils.renderPage(AppState.templatePdfDoc, 1, canvas, 440);
  } catch (err) {
    UI.showToast('Failed to load template PDF: ' + err.message, 'error');
  }
}

async function runAnalysis() {
  if (!AppState.sourceText) {
    UI.showToast('No text extracted. Please load a PDF first.', 'error');
    return;
  }

  if (!AppState.apiKey) {
    UI.showToast('Please enter your Anthropic API key first.', 'error');
    document.getElementById('api-key-input').focus();
    return;
  }

  if (!AppState.selectedTemplate) {
    UI.showToast('Please select a document template first.', 'error');
    return;
  }

  AppState.isAnalyzing = true;
  document.getElementById('btn-analyze').disabled = true;
  document.getElementById('btn-analyze').textContent = '⏳ Analyzing...';

  const overlay = document.getElementById('analysis-overlay');
  overlay.style.display = 'flex';

  try {
    UI.updateProgress(20, 'Sending to Claude AI...');
    const result = await ClaudeService.analyze(AppState.sourceText, AppState.selectedTemplate);

    UI.updateProgress(80, 'Processing results...');
    await new Promise(r => setTimeout(r, 400));

    // Merge with template field metadata if not custom
    if (AppState.selectedTemplate !== 'custom') {
      const template = TEMPLATES.find(t => t.id === AppState.selectedTemplate);
      result.fields = result.fields.map(rf => {
        const meta = template.fields.find(tf => tf.key === rf.key);
        return { ...rf, type: meta?.type || 'text', label: meta?.label || rf.label || rf.key };
      });
    }

    UI.updateProgress(100, 'Done!');
    UI.renderAnalysisResults(result);
    UI.renderOutputForm(result);

    UI.setStep(3);
    UI.showToast(`Extracted ${result.fields.length} fields successfully!`, 'success');

    // Switch to output tab
    setTimeout(() => switchTab('output'), 600);
  } catch (err) {
    UI.showToast('Analysis failed: ' + err.message, 'error');
  } finally {
    AppState.isAnalyzing = false;
    overlay.style.display = 'none';
    document.getElementById('btn-analyze').disabled = false;
    document.getElementById('btn-analyze').textContent = '🔍 Analyze PDF';
  }
}

async function generateOutputPdf() {
  if (!AppState.analysisResult) {
    UI.showToast('Run analysis first.', 'error');
    return;
  }

  AppState.isGenerating = true;
  document.getElementById('btn-generate').disabled = true;
  document.getElementById('btn-generate').textContent = '⏳ Generating...';

  try {
    // Merge current edits back into fields
    const fields = AppState.analysisResult.fields.map(f => ({
      ...f,
      value: AppState.outputFields[f.key] ?? f.value
    }));

    let pdfBytes;
    let filename;

    if (AppState.templateFile) {
      // Fill existing template PDF
      const templateData = await PdfUtils.readFile(AppState.templateFile);
      const result = await PdfGenerator.fillExistingPdf(templateData, fields);
      pdfBytes = result.bytes;
      filename = `filled_${AppState.templateFile.name}`;
      UI.showToast(`Filled ${result.filledCount}/${result.totalFields} form fields!`, 'success');
    } else {
      // Generate new styled PDF
      const docType = AppState.analysisResult.document_type || 'Document';
      const title = fields.find(f => f.key.includes('title') || f.key.includes('number') || f.key.includes('name'))?.value || docType;
      pdfBytes = await PdfGenerator.generateFilledPdf(fields, docType, title);
      filename = `output_${AppState.selectedTemplate}_${Date.now()}.pdf`;
      UI.showToast('PDF generated successfully!', 'success');
    }

    PdfGenerator.downloadPdf(pdfBytes, filename);
    UI.setStep(4);

    document.getElementById('download-success').style.display = 'flex';
  } catch (err) {
    UI.showToast('PDF generation failed: ' + err.message, 'error');
    console.error(err);
  } finally {
    AppState.isGenerating = false;
    document.getElementById('btn-generate').disabled = false;
    document.getElementById('btn-generate').textContent = '📥 Generate & Download PDF';
  }
}

function updateField(key, value) {
  AppState.outputFields[key] = value;
  // Also update analysis result
  if (AppState.analysisResult) {
    const field = AppState.analysisResult.fields.find(f => f.key === key);
    if (field) field.value = value;
  }
}

function selectTemplate(id) {
  AppState.selectedTemplate = id;
  document.querySelectorAll('.template-card').forEach(el => {
    el.classList.toggle('selected', el.dataset.id === id);
  });
  document.getElementById('btn-analyze').disabled = !AppState.sourceText;

  const name = TEMPLATES.find(t => t.id === id)?.name || id;
  UI.showToast(`Template: ${name} selected`, 'info', 2000);
}

function clearSourceFile() {
  AppState.sourceFile = null;
  AppState.sourcePdfDoc = null;
  AppState.sourceText = '';
  AppState.currentSourcePage = 1;
  document.getElementById('source-file-chip').style.display = 'none';
  document.getElementById('source-preview').style.display = 'none';
  document.getElementById('extracted-text').textContent = '';
  document.getElementById('source-input').value = '';
  document.getElementById('btn-analyze').disabled = true;
  UI.setStep(1);
}

function clearTemplateFile() {
  AppState.templateFile = null;
  AppState.templatePdfDoc = null;
  document.getElementById('template-file-chip').style.display = 'none';
  document.getElementById('template-preview').style.display = 'none';
  document.getElementById('template-input').value = '';
}

async function changeSourcePage(delta) {
  if (!AppState.sourcePdfDoc) return;
  const newPage = AppState.currentSourcePage + delta;
  if (newPage < 1 || newPage > AppState.totalSourcePages) return;
  AppState.currentSourcePage = newPage;
  document.getElementById('source-page-info').textContent =
    `Page ${newPage} / ${AppState.totalSourcePages}`;
  await PdfUtils.renderPage(AppState.sourcePdfDoc, newPage, document.getElementById('source-canvas'), 440);
}

async function changeTemplatePage(delta) {
  if (!AppState.templatePdfDoc) return;
  const newPage = AppState.currentTemplatePage + delta;
  if (newPage < 1 || newPage > AppState.totalTemplatePages) return;
  AppState.currentTemplatePage = newPage;
  document.getElementById('template-page-info').textContent =
    `Page ${newPage} / ${AppState.totalTemplatePages}`;
  await PdfUtils.renderPage(AppState.templatePdfDoc, newPage, document.getElementById('template-canvas'), 440);
}

function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === `tab-${tab}`));
}

function saveApiKey() {
  const val = document.getElementById('api-key-input').value.trim();
  if (!val) {
    UI.showToast('Please enter an API key.', 'error');
    return;
  }
  AppState.apiKey = val;
  localStorage.setItem('pdf_analyzer_api_key', val);
  UI.showToast('API key saved!', 'success', 2000);
}

// ═══════════════════════════════════════════
//  APP BOOTSTRAP (Angular-style ngOnInit)
// ═══════════════════════════════════════════
function initApp() {
  const root = document.querySelector('app-root');
  root.innerHTML = `
    <div class="app-shell">
      <!-- HEADER -->
      <header class="app-header">
        <div class="logo">
          <div class="logo-icon">📄</div>
          PDF Analyzer
        </div>
        <span class="header-badge">AI Powered</span>
      </header>

      <!-- MAIN -->
      <main class="main-content">

        <!-- PIPELINE STEPS -->
        <div class="pipeline">
          <div class="step-pill active" data-step="1">
            <div class="step-num">1</div>
            <div class="step-label">Upload Source PDF</div>
          </div>
          <div class="step-arrow">›</div>
          <div class="step-pill" data-step="2">
            <div class="step-num">2</div>
            <div class="step-label">Configure & Analyze</div>
          </div>
          <div class="step-arrow">›</div>
          <div class="step-pill" data-step="3">
            <div class="step-num">3</div>
            <div class="step-label">Review & Edit</div>
          </div>
          <div class="step-arrow">›</div>
          <div class="step-pill" data-step="4">
            <div class="step-num">4</div>
            <div class="step-label">Generate PDF</div>
          </div>
        </div>

        <!-- API KEY -->
        <div class="api-key-section" style="max-width:600px;margin-bottom:24px">
          <label>⚠️ Anthropic API Key Required</label>
          <div class="api-key-row">
            <input type="password" id="api-key-input"
              placeholder="sk-ant-api03-..."
              value="${AppState.apiKey}"
            />
            <button class="btn btn-secondary" onclick="saveApiKey()">💾 Save</button>
          </div>
          <p class="text-muted" style="margin-top:6px">Key stored in browser localStorage. Get yours at <a href="https://console.anthropic.com" target="_blank" style="color:var(--accent)">console.anthropic.com</a></p>
        </div>

        <!-- WORKSPACE -->
        <div class="workspace">

          <!-- LEFT COLUMN: Source + Template -->
          <div style="display:flex;flex-direction:column;gap:20px">

            <!-- SOURCE PDF CARD -->
            <div class="card highlight" id="source-card">
              <div class="card-header">
                <div class="card-title">
                  <div class="icon icon-blue">📤</div>
                  Source PDF <span class="badge badge-blue" style="margin-left:6px">SCAN</span>
                </div>
              </div>
              <div class="card-body">
                <div class="drop-zone" id="source-drop"
                  ondragover="event.preventDefault(); this.classList.add('dragover')"
                  ondragleave="this.classList.remove('dragover')"
                  ondrop="event.preventDefault(); this.classList.remove('dragover'); handleSourceFile(event.dataTransfer.files[0])">
                  <input type="file" accept=".pdf" id="source-input"
                    onchange="handleSourceFile(this.files[0])" />
                  <span class="drop-icon">📄</span>
                  <div class="drop-title">Drop your PDF here</div>
                  <div class="drop-sub">or click to browse — invoices, contracts, medical forms...</div>
                </div>
                <div class="file-chip" id="source-file-chip" style="display:none"></div>
                <div id="source-preview" style="display:none;flex-direction:column;gap:8px;margin-top:14px">
                  <div class="pdf-preview">
                    <canvas id="source-canvas"></canvas>
                  </div>
                  <div class="preview-nav">
                    <button onclick="changeSourcePage(-1)">◀</button>
                    <span class="page-info" id="source-page-info">Page 1 / 1</span>
                    <button onclick="changeSourcePage(1)">▶</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- OUTPUT TEMPLATE CARD -->
            <div class="card">
              <div class="card-header">
                <div class="card-title">
                  <div class="icon icon-green">📋</div>
                  Output Template <span class="badge badge-green" style="margin-left:6px">OPTIONAL</span>
                </div>
              </div>
              <div class="card-body">
                <p class="text-muted" style="margin-bottom:12px">Upload a fillable PDF form to auto-populate, or leave empty to generate a new styled PDF.</p>
                <div class="drop-zone" id="template-drop" style="padding:28px 16px"
                  ondragover="event.preventDefault(); this.classList.add('dragover')"
                  ondragleave="this.classList.remove('dragover')"
                  ondrop="event.preventDefault(); this.classList.remove('dragover'); handleTemplateFile(event.dataTransfer.files[0])">
                  <input type="file" accept=".pdf" id="template-input"
                    onchange="handleTemplateFile(this.files[0])" />
                  <span class="drop-icon" style="font-size:28px">📎</span>
                  <div class="drop-title" style="font-size:13px">Upload fillable PDF form (optional)</div>
                </div>
                <div class="file-chip" id="template-file-chip" style="display:none"></div>
                <div id="template-preview" style="display:none;flex-direction:column;gap:8px;margin-top:14px">
                  <div class="pdf-preview">
                    <canvas id="template-canvas"></canvas>
                  </div>
                  <div class="preview-nav">
                    <button onclick="changeTemplatePage(-1)">◀</button>
                    <span class="page-info" id="template-page-info">Page 1 / 1</span>
                    <button onclick="changeTemplatePage(1)">▶</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- RIGHT COLUMN: Config + Results -->
          <div style="display:flex;flex-direction:column;gap:20px">

            <!-- TEMPLATE SELECTOR + ANALYSIS -->
            <div class="card">
              <div class="card-header">
                <div class="card-title">
                  <div class="icon icon-orange">⚙️</div>
                  Document Type & Analysis
                </div>
              </div>
              <div class="card-body">
                <div class="field-label" style="margin-bottom:8px">Select document type to extract:</div>
                <div class="template-grid">
                  ${TEMPLATES.map(t => `
                    <div class="template-card" data-id="${t.id}" onclick="selectTemplate('${t.id}')">
                      <div class="template-icon">${t.icon}</div>
                      <div class="template-name">${t.name}</div>
                      <div class="template-desc">${t.desc}</div>
                    </div>
                  `).join('')}
                </div>

                <div class="divider"></div>

                <!-- Extracted Text Preview -->
                <div class="field-label" style="margin-bottom:6px">
                  Extracted Text Preview
                  <span id="char-count" class="text-muted" style="font-size:11px;margin-left:8px"></span>
                </div>
                <div class="extracted-text" id="extracted-text">Upload a PDF to see extracted text here...</div>

                <div class="mt-16" style="position:relative">
                  <div class="progress-bar-wrap">
                    <div class="progress-bar-fill" id="progress-bar" style="width:0%"></div>
                  </div>
                  <p id="progress-text" class="text-muted" style="font-size:11px;text-align:center"></p>
                  <div class="loading-overlay" id="analysis-overlay" style="display:none;border-radius:var(--radius)">
                    <div class="spinner"></div>
                    <div class="loading-text">Analyzing with Claude AI...</div>
                  </div>
                </div>

                <div class="mt-16 flex-row">
                  <button class="btn btn-primary btn-lg w-full" id="btn-analyze" onclick="runAnalysis()" disabled>
                    🔍 Analyze PDF with AI
                  </button>
                </div>
              </div>
            </div>

            <!-- RESULTS CARD -->
            <div class="card">
              <div class="tab-nav">
                <button class="tab-btn active" data-tab="results" onclick="switchTab('results')">📊 Extracted Data</button>
                <button class="tab-btn" data-tab="output" onclick="switchTab('output')">✏️ Output Fields</button>
              </div>

              <div id="tab-results" class="tab-content active">
                <div id="analysis-results">
                  <div style="text-align:center;padding:40px 20px;color:var(--text-muted)">
                    <div style="font-size:40px;margin-bottom:12px">🤖</div>
                    <div style="font-size:14px;font-weight:500;margin-bottom:6px">AI Analysis Results</div>
                    <div style="font-size:12px">Upload a PDF and click Analyze to see extracted fields here</div>
                  </div>
                </div>
              </div>

              <div id="tab-output" class="tab-content">
                <div id="output-form">
                  <div style="text-align:center;padding:40px 20px;color:var(--text-muted)">
                    <div style="font-size:40px;margin-bottom:12px">📝</div>
                    <div style="font-size:13px">Output fields will appear here after analysis</div>
                  </div>
                </div>
              </div>

              <!-- Success Banner -->
              <div id="download-success" style="display:none;align-items:center;gap:10px;padding:14px 22px;background:var(--success-dim);border-top:1px solid rgba(57,211,83,0.2)">
                <span style="font-size:20px">✅</span>
                <div>
                  <div style="font-size:13px;font-weight:600;color:var(--success)">PDF Generated & Downloaded!</div>
                  <div class="text-muted">Check your downloads folder.</div>
                </div>
              </div>

              <!-- ACTION BAR -->
              <div class="action-bar">
                <div class="left">
                  <button class="btn btn-secondary" onclick="clearSourceFile()">🗑 Clear All</button>
                </div>
                <div class="right">
                  <button class="btn btn-success btn-lg" id="btn-generate" onclick="generateOutputPdf()" disabled>
                    📥 Generate & Download PDF
                  </button>
                </div>
              </div>
            </div>

          </div><!-- end right col -->
        </div><!-- end workspace -->
      </main>

      <footer class="app-footer">
        PDF Analyzer — Scan any PDF with AI and fill another PDF automatically &nbsp;•&nbsp;
        Powered by Claude claude-sonnet-4-20250514 &nbsp;•&nbsp; Uses PDF.js for parsing &amp; pdf-lib for generation
      </footer>
    </div>

    <!-- TOAST NOTIFICATIONS -->
    <div class="toast-container" id="toast-container"></div>
  `;

  // Wire up generate button enable/disable
  const observer = setInterval(() => {
    const btn = document.getElementById('btn-generate');
    if (btn && AppState.analysisResult) btn.disabled = false;
  }, 500);
}

// Bootstrap
document.addEventListener('DOMContentLoaded', initApp);
