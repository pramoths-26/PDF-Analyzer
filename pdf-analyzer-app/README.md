# 📄 PDF Analyzer & Form Filler

An Angular-style web app that scans any PDF, uses **Claude AI** to extract structured data, and fills another PDF automatically.

## ✨ Features

- **Upload & Preview** any PDF with page navigation
- **AI-Powered Extraction** using Claude claude-sonnet-4-20250514 (Anthropic API)
- **6 Document Templates**: Invoice, Medical Form, Contract, Resume, Report, Custom
- **Custom Auto-Detection**: Claude identifies and extracts all fields automatically
- **Fill Existing PDFs**: Upload a fillable PDF form — fields are matched and auto-populated
- **Generate New PDFs**: Creates a beautifully styled output PDF with all extracted data
- **Edit Before Export**: Review and correct any AI-extracted field before generating
- **Confidence Indicators**: See High / Medium / Low confidence per field
- **API Key persisted** in localStorage

## 🚀 Setup

### Option 1 — Open directly (no server needed)
```bash
# Just open index.html in any modern browser
open index.html
# or
double-click index.html
```

### Option 2 — Local server (recommended for CORS)
```bash
# Python
python3 -m http.server 8080

# Node.js  
npx serve .

# Then open http://localhost:8080
```

## 🔑 API Key

1. Get your key at [console.anthropic.com](https://console.anthropic.com)
2. Paste it into the **API Key** field in the app
3. Click **Save** — it's stored in localStorage

## 🛠️ Architecture

```
pdf-analyzer-app/
├── index.html              # Entry point
└── src/
    ├── styles.css          # Global design system
    └── main.js             # App logic (Angular-style components)
        ├── AppState        # Centralized state (like NgRx store)
        ├── PdfUtils        # PDF.js wrapper (load, extract, render)
        ├── ClaudeService   # Anthropic API calls
        ├── PdfGenerator    # pdf-lib output generation
        └── UI              # Component renderers
```

## 📦 Dependencies (CDN, no install needed)

| Library | Purpose |
|---------|---------|
| `PDF.js 3.11` | PDF parsing, text extraction, canvas rendering |
| `pdf-lib 1.17` | PDF generation and form filling |
| `Anthropic API` | Claude AI for intelligent data extraction |
| `Inter + JetBrains Mono` | Google Fonts |

## 💡 How It Works

1. **Upload Source PDF** → PDF.js renders a preview and extracts all text
2. **Select Template** → Choose Invoice, Medical, Contract, Resume, Report, or Custom
3. **Analyze** → Sends extracted text to Claude API with a structured extraction prompt
4. **Review** → Edit any AI-extracted field in the Results panel
5. **Generate** → Creates a filled PDF (either populates your template form, or generates a new styled PDF)

## 🔧 Extending to Angular

This app uses an Angular-style component pattern that maps directly to Angular:

```typescript
// AppState → @Injectable({ providedIn: 'root' }) + BehaviorSubjects
// PdfUtils → @Injectable service
// ClaudeService → @Injectable HttpClient service
// UI.renderX() → Component @Input() bindings + *ngFor templates
// initApp() → AppComponent ngOnInit()
```

To migrate to full Angular:
```bash
ng new pdf-analyzer --standalone
ng generate service pdf-utils
ng generate service claude
ng generate component pdf-upload
ng generate component analysis-results
ng generate component output-form
```

## 🎨 Design Tokens

| Token | Value | Use |
|-------|-------|-----|
| `--bg-primary` | `#0d1117` | Page background |
| `--accent` | `#4f8ef7` | Actions, links, highlights |
| `--success` | `#39d353` | Completions, high confidence |
| `--warning` | `#f0a000` | Medium confidence, API key |
| `--font-sans` | Inter | Body text |
| `--font-mono` | JetBrains Mono | Code, extracted text |
