# Kioo AI

**Offline policy and delivery intelligence for sensitive institutional documents.**

Kioo turns local PDF, Word, text and spreadsheet files into a traceable knowledge workspace. It is designed for policy teams, delivery units and executive offices that cannot send internal material to a cloud API.

- **No API keys**
- **No cloud inference or telemetry**
- **LM Studio** for local chat and embedding models
- **Qdrant Embedded** for vectors on the same machine
- **LangGraph** retrieval agent that plans, searches, grades evidence and retries
- **Semantic chunking** that finds changes in meaning instead of cutting at a fixed character count
- **Source metadata and inline citations** on every answer
- **Swahili-first interface**, with English questions also supported
- **Safe local fallback** that still indexes, searches and quotes evidence when LM Studio is off

> Kioo is an MVP and decision-support tool, not an official records system or autonomous decision-maker. See [Security boundary](#security-boundary) before using real classified material.

## What is included

| Workspace | Purpose |
|---|---|
| **Muhtasari Mkuu** | Executive pulse, recent activity, document health and delivery alerts |
| **Maktaba ya Nyaraka** | Upload, classify, search, download and delete local source files |
| **Uliza Kioo** | Agentic document chat with retrieval trace and clickable evidence |
| **Utekelezaji** | Target-vs-actual dashboard populated from CSV/XLSX delivery data |
| **Policy Lab** | Evidence-grounded policy scenario analysis with explicit assumptions and gaps |
| **Mipangilio** | Local LM Studio model selection, connection test and storage information |

Sample files in `samples/` are deliberately fictional and are clearly labelled as examples.

## Architecture

```text
Browser (React + Vite)
       │ relative /api requests only
       ▼
FastAPI ───────── SQLite (metadata, activity, conversations, indicators)
   │
   ├── Document parser (PDF / DOCX / TXT / MD / CSV / XLSX)
   ├── Semantic chunker
   ├── LangGraph: plan → retrieve → grade → rewrite/retry → answer
   │                         │
   │                         └── Qdrant Embedded (local vector files)
   │
   └── OpenAI-compatible localhost API ── LM Studio

Persistent files: ./data/  (git-ignored)
Outbound cloud calls made by Kioo: none
```

The frontend never calls `localhost` directly. It calls relative `/api` routes; FastAPI or Vite's development proxy handles them. LM Studio is contacted only by the backend on loopback.

## Quick start

### Requirements

- Python 3.11+
- Node.js 20+
- npm
- Optional: [LM Studio](https://lmstudio.ai/) installed locally

### One-command setup

```bash
./scripts/setup.sh
./scripts/start.sh
```

Open **http://127.0.0.1:8000**.

For development with hot reload:

```bash
./scripts/dev.sh
# frontend: http://127.0.0.1:5173
# API docs: http://127.0.0.1:8000/api/docs
```

Manual commands are also available:

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

## Configure LM Studio

Kioo works without LM Studio by using a deterministic local feature-hashing index and extractive answers. For semantic retrieval and full synthesis:

1. In LM Studio, download and load a multilingual **instruct/chat model** appropriate for your RAM/VRAM.
2. Load an **embedding model** supported by LM Studio. A multilingual embedding model is preferable for mixed Swahili/English material.
3. Open **Developer / Local Server** and start the OpenAI-compatible server (normally port `1234`).
4. In Kioo, open **Mipangilio** and test `http://127.0.0.1:1234/v1`.
5. Select or type the loaded chat and embedding model IDs, then save.

Model files may need internet for their first download. Once the models and application dependencies are installed, inference and document use can remain offline. The settings API rejects non-loopback LM Studio URLs.

### Model changes and fallback index

Every newly ingested chunk receives a dependency-free 384-dimensional backup vector in addition to its LM Studio semantic vector. This means the library remains searchable if LM Studio is stopped or if the active model changes. For best semantic quality after changing embedding models, re-upload/re-index the affected files in a future release with a dedicated re-index command.

## Upload formats

Supported: `PDF`, `DOCX`, `TXT`, `MD`, `CSV`, `XLSX` (default maximum: 40 MB per file).

- Text PDFs are supported. Scanned/image-only PDFs need OCR before upload.
- DOCX headings and tables are preserved as section metadata.
- XLSX worksheets are preserved as section metadata.
- Original files are stored under `data/uploads/`; vectors are under `data/qdrant/`.
- SHA-256 checksums prevent accidental duplicate ingestion.

### Delivery spreadsheet schema

A CSV/XLSX becomes structured dashboard data when it contains these columns (English or the common Swahili aliases shown):

| Required | Accepted examples |
|---|---|
| Institution | `MDA`, `Wizara`, `Taasisi`, `Ministry` |
| Initiative | `Initiative`, `Mradi`, `Agizo`, `Kipaumbele` |
| Indicator | `Indicator`, `Kiashiria`, `KPI` |
| Target | `Target`, `Lengo`, `Planned` |
| Actual | `Actual`, `Halisi`, `Imefikiwa`, `Utekelezaji` |

Optional columns: `Unit`, `Status`, `Due Date`, `Owner`. Status values can be `on_track`, `at_risk`, `critical`, `vizuri`, `hatarini`, or `imechelewa`. If status is blank, Kioo derives it from actual/target for dashboard presentation.

See `samples/delivery_metrics_sample.csv`.

## How agentic retrieval works

1. **Plan** — convert the question into a focused search query while preserving names, periods and indicators.
2. **Retrieve** — query Qdrant using local semantic vectors and the durable backup index.
3. **Grade** — independently estimate whether the evidence can answer the question.
4. **Rewrite** — when evidence is weak, add relevant Swahili/English terms and retry (maximum two searches by default).
5. **Answer** — synthesize only supplied excerpts and cite them as `[1]`, `[2]`, etc.
6. **Fail safely** — if no evidence exists, say so; if the LLM is unavailable, quote the most relevant local excerpts instead of fabricating an answer.

The UI exposes this trace next to each response.

## Configuration

Copy `.env.example` to `.env` if defaults need changing:

```bash
cp .env.example .env
```

All variables use the `KIOO_` prefix. The application also stores user-editable LM Studio settings in local SQLite.

## Tests

```bash
make test
```

The suite covers spreadsheet extraction, deterministic offline embeddings, semantic chunk metadata, Qdrant retrieval and citation-producing offline RAG. The frontend command runs strict TypeScript compilation plus a production build.

## Security boundary

Kioo itself has no cloud SDK, analytics, remote model provider or API-key integration. That is necessary, but **not sufficient by itself for classified production use**.

Before handling contracts, medical records, intelligence, anti-corruption material or other restricted data, deploy behind an approved institutional security boundary and add or verify:

- full-disk encryption and encrypted, tested backups;
- OS accounts, strong authentication, RBAC and session controls;
- malware scanning and file-content validation on ingestion;
- network egress controls at OS/firewall level, not only application validation;
- signed builds, dependency review/SBOM and vulnerability patching;
- records retention, legal hold, deletion and audit policies;
- model provenance, evaluation, prompt-injection testing and human approval rules;
- tamper-evident audit logs and trusted timestamps;
- OCR suitable for local languages and document quality;
- high-availability and disaster recovery if used operationally.

The current MVP is single-user and trusts anyone who can access the local web server. Do not expose port 8000 to an untrusted network without adding authentication and TLS. Source citations support verification, but generated analysis must still be reviewed by a qualified officer.

## Repository layout

```text
backend/app/                 FastAPI, ingestion, LangGraph agent, Qdrant services
backend/tests/               Offline core tests
frontend/src/                React/TypeScript interface
samples/                     Fictional sample policy and delivery files
scripts/setup.sh             Install and production build
scripts/dev.sh               Local development servers
scripts/start.sh             Single-process production-style server
```

## License

No license has been added yet. Treat the repository as all-rights-reserved until the owner chooses one.
