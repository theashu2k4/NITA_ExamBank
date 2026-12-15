# NITA ExamBank — ML Service (Python + FastAPI)

Standalone NLP & information retrieval service for PYQ question extraction, syllabus topic classification, historical topic-frequency analysis, and semantic question search.

## Tech Stack
- **API Framework:** FastAPI + Uvicorn
- **PDF Extraction:** `pypdf`
- **Text Preprocessing:** Regex header/boilerplate stripping & question segmentation (`app/preprocessor.py`)
- **Topic Classification:** TF-IDF (1–2 n-grams) + Logistic Regression (`scikit-learn`)
- **Semantic Search:** Sentence Transformers (`all-MiniLM-L6-v2`) + L2-normalized cosine similarity (`numpy`)
- **Testing:** `pytest` + FastAPI `TestClient`

## Setup & Run
```powershell
cd ml-service
python -m venv .venv --system-site-packages
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

## API Endpoints
- `GET /ml/health` — Service status, indexed question count, and active embedding backend
- `POST /ml/extract-questions` — Extract & segment cleaned questions from an uploaded `.pdf` or raw text
- `POST /ml/analyze-topics` — Predict syllabus topics and confidence scores for questions
- `GET /ml/topic-frequency?subject=...` — Historical topic frequency grouped by topic and year
- `GET /ml/search?q=...&top_k=5&subject=...` — Semantic search across indexed PYQs
- `GET /ml/metrics` — Live evaluation metrics for classifier and semantic search

## Tests & Evaluation
```powershell
# Run API & pipeline tests
.venv\Scripts\python -m pytest -v

# Run model evaluation & generate eval/metrics_report.json
.venv\Scripts\python eval/evaluate_models.py
```

## Documented Evaluation Metrics (`eval/metrics_report.json`)

| Pipeline | Model / Method | Dataset / Benchmark | Result |
|---|---|---|---|
| Topic Classification | TF-IDF (1–2 n-grams) + Logistic Regression | 36 train / 12 held-out unseen phrasing (12 topics) | Accuracy: `1.0`, Macro F1: `1.0`, Weighted F1: `1.0` |
| Semantic Search | `sentence-transformers/all-MiniLM-L6-v2` + cosine similarity | 6 natural-language queries (`top_k=3`) | Hit@3: `1.0`, Precision@3: `1.0`, MRR: `1.0` |

