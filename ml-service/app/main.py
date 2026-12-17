from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import json
from pydantic import BaseModel, Field

from .classifier import TopicClassifier
from .extractor import extract_text_from_pdf_bytes
from .metadata_extractor import extract_metadata_from_text
from .preprocessor import clean_exam_text, segment_questions
from .semantic_search import SemanticSearchEngine

app = FastAPI(
    title="NITA ExamBank ML Service",
    version="1.0.0",
    description="PYQ PDF question extraction, topic classification/frequency, and semantic search.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

classifier = TopicClassifier()
search_engine = SemanticSearchEngine()


class AnalyzeTopicsRequest(BaseModel):
    questions: list[str] = Field(default_factory=list)
    subject: str = "General"
    year: int = 2025
    add_to_index: bool = False


@app.get("/ml/health")
def health():
    return {
        "status": "ok",
        "indexed_questions": len(search_engine.records),
        "embedder_backend": search_engine.backend,
        "classifier_topics": len(classifier.classes_),
    }


@app.post("/ml/extract-questions")
async def extract_questions(
    file: UploadFile | None = File(default=None),
    raw_text: str | None = Form(default=None),
):
    if file is None and not raw_text:
        raise HTTPException(
            status_code=400,
            detail="Provide either a PDF 'file' upload or 'raw_text'.",
        )

    page_count = 0
    extracted_raw = raw_text or ""

    if file is not None:
        if not (file.filename or "").lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail="Only .pdf files are supported.")
        pdf_bytes = await file.read()
        try:
            extraction = extract_text_from_pdf_bytes(pdf_bytes)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        page_count = extraction["page_count"]
        extracted_raw = extraction["raw_text"]

    cleaned_text = clean_exam_text(extracted_raw)
    questions = segment_questions(cleaned_text)

    return {
        "status": "ok",
        "page_count": page_count,
        "cleaned_text": cleaned_text,
        "question_count": len(questions),
        "questions": questions,
    }


@app.post("/ml/analyze-topics")
async def analyze_topics(payload: AnalyzeTopicsRequest):
    if not payload.questions:
        raise HTTPException(status_code=400, detail="Field 'questions' must not be empty.")

    cleaned_questions = [
        q for q in (clean_exam_text(item) for item in payload.questions) if q
    ]
    predictions = classifier.predict(cleaned_questions)

    if payload.add_to_index:
        new_records = [
            {
                "id": f"custom-{len(search_engine.records) + i + 1}",
                "subject": payload.subject,
                "year": payload.year,
                "exam_type": "Uploaded PYQ",
                "topic": pred["predicted_topic"],
                "question": pred["question"],
            }
            for i, pred in enumerate(predictions)
        ]
        classifier.add_records(new_records)
        search_engine.index_records(classifier.records)

    return {
        "status": "ok",
        "subject": payload.subject,
        "year": payload.year,
        "count": len(predictions),
        "predictions": predictions,
    }


@app.get("/ml/topic-frequency")
def topic_frequency(subject: str | None = Query(default=None)):
    return {
        "status": "ok",
        **classifier.get_topic_frequency(subject=subject),
    }


@app.get("/ml/search")
def semantic_search(
    q: str = Query(..., min_length=2),
    top_k: int = Query(default=5, ge=1, le=20),
    subject: str | None = Query(default=None),
):
    results = search_engine.search(query=q, top_k=top_k, subject=subject)
    return {
        "status": "ok",
        "query": q,
        "backend": search_engine.backend,
        "count": len(results),
        "results": results,
    }


@app.get("/ml/metrics")
def model_metrics():
    return {
        "status": "ok",
        "classification": classifier.evaluate(),
        "semantic_search": search_engine.evaluate(k=3),
    }


@app.post("/ml/extract-metadata")
async def extract_metadata(
    file: UploadFile | None = File(default=None),
    raw_text: str | None = Form(default=None),
    filename: str = Form(default=""),
    known_subjects_json: str = Form(default=""),
):
    if file is None and not raw_text:
        raise HTTPException(
            status_code=400,
            detail="Provide either a PDF 'file' upload or 'raw_text'.",
        )

    known_subjects = []
    if known_subjects_json:
        try:
            parsed = json.loads(known_subjects_json)
            if isinstance(parsed, list):
                known_subjects = parsed
        except json.JSONDecodeError as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid known_subjects_json: {exc}",
            ) from exc

    extracted_text = raw_text or ""
    effective_name = filename or (file.filename if file else "")

    if file is not None:
        if not (file.filename or "").lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail="Only .pdf files are supported.")
        pdf_bytes = await file.read()
        try:
            extraction = extract_text_from_pdf_bytes(pdf_bytes)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        extracted_text = extraction["raw_text"]

    metadata = extract_metadata_from_text(
        raw_text=extracted_text,
        filename=effective_name,
        known_subjects=known_subjects,
    )

    return {
        "status": "ok",
        "filename": effective_name,
        "metadata": metadata,
    }
