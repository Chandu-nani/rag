<div align="center">

# 🧠 RAG — Open Source AI Knowledge Base

**A fully open-source Retrieval-Augmented Generation pipeline built inside n8n, running in Docker.**  
Drop files into Google Drive → they get chunked, embedded, and made instantly queryable via chat.

[![n8n](https://img.shields.io/badge/n8n-workflow-orange?logo=n8n)](https://n8n.io)
[![Groq](https://img.shields.io/badge/LLM-Groq%20Llama%203.3%2070B-blue)](https://groq.com)
[![Gemini](https://img.shields.io/badge/Embeddings-Gemini%20Embedding%20001-4285F4?logo=google)](https://ai.google.dev)
[![Postgres](https://img.shields.io/badge/Vector%20Store-pgvector-336791?logo=postgresql)](https://github.com/pgvector/pgvector)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

</div>

---

## ✨ What This Does

| Capability | Detail |
|---|---|
| 📂 **Auto-ingestion** | Watches a Google Drive folder — new or updated files are processed automatically |
| 📄 **Multi-format** | PDF, Google Docs, Excel (`.xlsx`), CSV, plain text |
| 🧩 **Smart chunking** | Rule-based paragraph chunking + Gemini LLM for document-level summaries |
| 🔍 **Semantic search** | pgvector cosine similarity + Cohere reranker for precision |
| 💬 **Chat interface** | Public webhook chat with persistent memory (Postgres-backed) |
| 📊 **SQL over tables** | CSV/Excel files are stored row-by-row so the agent can run live SQL queries |
| 🔄 **Rate-limit safe** | Batches 5 chunks at a time with 15s delay to stay within Gemini free tier |

---

## 🏗️ Architecture

```
Google Drive
    │
    ├─[fileCreated]──────────────────────────────────────┐
    └─[fileUpdated]──────────────────────────────────────┤
                                                         ▼
                                               Loop Over Items
                                                    │
                                               Set File ID
                                                    │
                                    ┌───────────────┴───────────────┐
                                    │  Delete Old Vectors & Rows    │
                                    └───────────────┬───────────────┘
                                                    │
                                         Insert Document Metadata
                                                    │
                                            Download File
                                                    │
                                    ┌───────────────▼───────────────┐
                                    │           Switch               │
                                    │  xlsx│csv│pdf│doc│other       │
                                    └──┬────┬────┬────┬────────────┘
                                       │    │    │    │
                                    Excel  CSV  PDF  Text
                                       │    │    │    │
                                       ├────┘    └────┤
                                       │              │
                                  Aggregate      LangChain Code
                                  Summarize      (Smart Chunker)
                                  Set Schema          │
                                       │         Batch Embeddings (5/batch)
                                       │              │
                                       └──────────────┤
                                                      │
                                              Rate Limit Delay
                                              (15s between batches)
                                                      │
                                           PGVector Insert (documents_pg)


Chat Webhook ──► RAG AI Agent (Groq Llama 3.3-70B)
                      │
          ┌───────────┼──────────────┐
          │           │              │
   List Documents  Get File     Query Rows     PGVector Search
   (metadata)      Contents     (SQL on CSV)   + Cohere Rerank
          │
   Postgres Chat Memory (session history)
```

---

## 📁 Repository Structure

```
rag/
├── workflow/
│   └── rag_workflow.json        # Import this into n8n
├── langchain/
│   └── smart_chunker.js         # LangChain Code node (extracted & documented)
├── sql/
│   ├── setup.sql                # Run once — creates tables
│   └── cleanup.sql              # Cleanup + diagnostic queries
├── docker-compose.yml           # n8n + Postgres stack
└── README.md
```

---

## 🚀 Quick Start

### 1. Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- Google account (Drive + Gemini API)
- [Groq API key](https://console.groq.com) (free)
- [Cohere API key](https://dashboard.cohere.com) (free tier available)

### 2. Run n8n + Postgres in Docker

```bash
docker compose up -d
```

> n8n will be at `http://localhost:5678`

**`docker-compose.yml`** (copy this to your machine):
```yaml
version: "3.8"
services:
  postgres:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_USER: n8n
      POSTGRES_PASSWORD: n8n
      POSTGRES_DB: n8n
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  n8n:
    image: n8nio/n8n:latest
    ports:
      - "5678:5678"
    environment:
      - DB_TYPE=postgresdb
      - DB_POSTGRESDB_HOST=postgres
      - DB_POSTGRESDB_PORT=5432
      - DB_POSTGRESDB_DATABASE=n8n
      - DB_POSTGRESDB_USER=n8n
      - DB_POSTGRESDB_PASSWORD=n8n
      - N8N_ENCRYPTION_KEY=your-random-32-char-key
    depends_on:
      - postgres
    volumes:
      - n8n_data:/home/node/.n8n

volumes:
  postgres_data:
  n8n_data:
```

### 3. Set Up the Database

Connect to Postgres and run:
```bash
docker exec -it <postgres-container-id> psql -U n8n -d n8n -f /path/to/sql/setup.sql
```

Or paste the contents of [`sql/setup.sql`](sql/setup.sql) into any Postgres client.

### 4. Import the Workflow

1. Open n8n → **Workflows** → **Import from file**
2. Select `workflow/rag_workflow.json`
3. Add your credentials (see below)

### 5. Configure Credentials

| Credential | Where to get it |
|---|---|
| **Google Drive OAuth2** | [Google Cloud Console](https://console.cloud.google.com) → APIs & Services → Credentials |
| **Google Gemini (PaLM) API** | [Google AI Studio](https://aistudio.google.com/app/apikey) |
| **Groq API** | [console.groq.com](https://console.groq.com) |
| **Cohere API** | [dashboard.cohere.com](https://dashboard.cohere.com) |
| **Postgres** | Use `localhost:5432`, db `n8n`, user `n8n`, pass `n8n` |

### 6. Set Your Google Drive Folder ID

In the **File Created** and **File Updated** trigger nodes, replace `YOUR_FOLDER_ID` with your actual Google Drive folder ID (found in the folder's URL).

### 7. First-Time DB Table Creation

Run these two n8n nodes **once manually**:
- `Create Document Metadata Table`
- `Create Document Rows Table (for Tabular Data)`

### 8. Activate & Chat!

- **Activate** the workflow
- Drop a PDF/CSV/Doc into your Google Drive folder
- Open the **Chat** interface from the `When chat message received` node
- Ask questions about your documents 🎉

---

## 🔄 Workflow Sections

### Section 1 — RAG AI Agent (Chat)
The conversational interface. Uses **Groq Llama 3.3-70B** with three tools:
- `List Documents` — shows what's in the knowledge base
- `Get File Contents` — full-text retrieval from pgvector
- `Query Document Rows` — runs live SQL on CSV/Excel data
- `PGVector RAG Search` — semantic search with Cohere reranking

### Section 2 — Document Ingestion Pipeline
Triggered by Google Drive file create/update events:
1. Loops through files, deletes stale embeddings
2. Downloads and routes by MIME type
3. For **documents** (PDF, Docs, text): smart-chunks with [`langchain/smart_chunker.js`](langchain/smart_chunker.js), embeds with Gemini
4. For **tabular files** (CSV, Excel): stores raw rows in `document_rows` + embeds a summary

### Section 3 — Vector Store Cleanup *(disabled by default)*
Runs on a schedule to check for trashed Drive files and removes their data from Postgres. Enable and configure the `Check Every 15 Minutes` schedule trigger to activate.

---

## ⚙️ Customisation

| What | Where |
|---|---|
| Change LLM | Swap `Groq Chat Model` node for any n8n-supported LLM |
| Adjust chunk size | `smart_chunker.js` → `MAX_CHUNK`, `MIN_CHUNK`, `OVERLAP` |
| Change embedding model | `Embeddings Google Gemini` nodes → `modelName` |
| Watch multiple folders | Duplicate the trigger nodes with different folder IDs |
| Rate limit delay | `Rate Limit Delay` node → change `DELAY_MS` |
| Reranker top-N | `Reranker Cohere` node → `topN` |

---

## 📄 License

MIT — free to use, modify, and distribute.

---

<div align="center">
Built with ❤️ using <a href="https://n8n.io">n8n</a> · <a href="https://groq.com">Groq</a> · <a href="https://ai.google.dev">Google Gemini</a> · <a href="https://github.com/pgvector/pgvector">pgvector</a>
</div>
