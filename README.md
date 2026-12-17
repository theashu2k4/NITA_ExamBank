# NITA ExamBank V2 (MERN + FastAPI ML)

A full-stack academic resource portal and PYQ intelligence platform built for NIT Agartala students—evolving the original static HTML/JS portal (`204` subjects, `153` Google Drive PYQ links) into a structured **MERN + Python/FastAPI** engineering project.

---

## Architecture Overview

```text
React + Vite Frontend (client/, :5173)
   ├── /api/* & /uploads/* ──▶ Node.js + Express REST API (server/, :5000) ──▶ MongoDB (Subject, Resource, User)
   └── /ml/*               ──▶ Python + FastAPI ML Service (ml-service/, :8000)
                                   ├── pypdf + Regex Question Extractor & Preprocessor
                                   ├── TF-IDF + LogisticRegression Topic Classifier
                                   └── Sentence Transformers (all-MiniLM-L6-v2) Semantic Search
```

---

## Core Features

1. **5 Academic Resource Categories & Student Navigation**
   - Categories: `PYQ`, `Notes`, `Assignment`, `Class Test`, `Lab Manual`.
   - Navigation flow: `Branch -> Semester -> Subject -> Resource Category -> Available Resources -> Download`.
   - Preserves NIT Agartala's **Semester 1 & 2 `Common` branch** rule and all **204** legacy subjects / **153** Google Drive links (`server/seedV2.js`).
2. **Authentication & Role-Based Access Control (RBAC)**
   - Student signup/login, `bcryptjs` password hashing, stateless JWT authentication (`Bearer`), and `student` / `admin` roles.
   - Public signup enforces `student` role to prevent privilege escalation; write routes require `protect` + `authorize("admin")`.
3. **Admin Resource & Subject Management**
   - Add, edit, and delete subjects (auto-syncing renames to attached resources) and resources.
   - Supports **local PDF uploads** (`multer`, `.pdf`-only, `10 MB` cap, served at `/uploads/...` with automatic file cleanup) as well as **Google Drive URLs**.
4. **Backend Engineering & Testing**
   - Compound & text indexes in Mongoose, pagination (`page`, `limit`), filtering, centralized error handling (`ValidationError`, `CastError`, `MulterError`, `11000`), and automated `node:test` + `supertest` integration tests.
5. **ML Service (`ml-service/`)**
   - Extracts and cleans text from uploaded PYQ PDFs (stripping exam headers, marks tags, and page numbers).
   - Classifies questions into syllabus topics and aggregates historical topic frequencies by year.
   - Provides semantic question search using Sentence Transformers (`all-MiniLM-L6-v2`) and cosine similarity.

---

## Database Design (`server/models/`)

| Model | Key Fields | Indexes |
|---|---|---|
| `Subject` | `branch`, `semester`, `name`, `code`, `isActive` | Unique `{ branch: 1, semester: 1, name: 1 }` |
| `Resource` | `subjectId`, `branch`, `semester`, `subject`, `category`, `title`, `examType`, `year`, `storageType`, `url`, `fileName` | `{ branch: 1, semester: 1, subject: 1, category: 1, year: -1 }`, `{ subjectId: 1, category: 1 }`, partial unique PYQ slot index, text index `{ title, subject }` |
| `User` | `name`, `email`, `passwordHash` (`select: false`), `role`, `branch`, `semester` | Unique `{ email: 1 }` |

---

## API Reference

### Express Backend (`server/`, Port `5000`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server, DB status, and collection counts |
| `GET` | `/api/branches` | Public | List all 9 NIT Agartala branches |
| `GET` | `/api/categories` | Public | List all 5 resource categories |
| `GET` | `/api/v2/subjects?branch=&semester=` | Public | Subjects for branch/semester (applies Sem 1–2 `Common`) |
| `GET` | `/api/resources` | Public | Filtered & paginated resources (`page`, `limit`, `category`, `year`, `search`) |
| `POST` | `/api/auth/register` | Public | Student signup (returns JWT) |
| `POST` | `/api/auth/login` | Public | User login (returns JWT) |
| `GET` | `/api/auth/me` | Authenticated | Current user profile |
| `POST/PATCH/DELETE` | `/api/subjects` | Admin | Create, rename, or delete subjects (`?force=true`) |
| `POST/PATCH/DELETE` | `/api/resources` | Admin | Upload PDF (`multipart/form-data`) or save Drive URL |

### FastAPI ML Service (`ml-service/`, Port `8000`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/ml/health` | Service status, indexed question count, and active encoder |
| `POST` | `/ml/extract-questions` | Extract & clean segmented questions from uploaded PDF or raw text |
| `POST` | `/ml/analyze-topics` | Classify question topics with confidence scores |
| `GET` | `/ml/topic-frequency?subject=` | Historical topic counts grouped by topic and year |
| `GET` | `/ml/search?q=&top_k=&subject=` | Semantic question search via Sentence Transformers |
| `GET` | `/ml/metrics` | Live classifier & semantic retrieval evaluation metrics |

---

## Documented ML Evaluation (`ml-service/eval/metrics_report.json`)

| Pipeline | Model / Approach | Evaluation Scope | Metrics |
|---|---|---|---|
| Topic Classifier | TF-IDF (1–2 n-grams) + Logistic Regression | `36` train questions, `12` held-out unseen phrasings (`12` topics) | Accuracy: `1.0`, Macro F1: `1.0`, Weighted F1: `1.0` |
| Semantic Search | `sentence-transformers/all-MiniLM-L6-v2` + cosine similarity | `6` natural-language queries (`top_k = 3`) | Hit@3: `1.0`, Precision@3: `1.0`, MRR: `1.0` |

---

## Local Setup & Running Everything

### 1. Backend (`server/`)
```powershell
cd server
copy .env.example .env   # Add MONGO_URI and JWT_SECRET
npm install
npm run seed:v2 -- --dry-run   # Preview 204 subjects & 153 Drive links (omit --dry-run to seed MongoDB)
npm run dev
```

### 2. ML Service (`ml-service/`)
```powershell
cd ml-service
python -m venv .venv --system-site-packages
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

### 3. React Frontend (`client/`)
```powershell
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Running Tests & Evaluations

```powershell
# Backend integration tests (9 tests across 4 suites)
cd server
npm test

# Frontend production build check
cd client
npm run build

# Python ML API tests (8 tests) and model evaluation
cd ml-service
.venv\Scripts\python -m pytest -v
.venv\Scripts\python eval/evaluate_models.py
```

---

## Deployment Structure
- `client/` — Standalone Vite + React frontend (build with `npm run build` -> `client/dist/`)
- `server/` — Self-contained Express + Mongoose API (includes `server/data/notes-data.js`, `npm run seed`, and `npm run create-admin`)
- `ml-service/` — Standalone Python + FastAPI ML service (`uvicorn app.main:app --port 8000`)

---

Built by **Ashutosh Chaubey** (NIT Agartala).
