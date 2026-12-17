import os
import sys
from pathlib import Path

os.environ.setdefault("USE_LIGHTWEIGHT_EMBEDDER", "1")

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from fastapi.testclient import TestClient
from app.main import app
from app.preprocessor import clean_exam_text, segment_questions


def build_valid_pdf_bytes(lines: list[str]) -> bytes:
    """Builds a valid single-page PDF 1.4 byte buffer with exact xref offsets."""
    escaped_ops = ["BT", "/F1 12 Tf", "50 750 Td"]
    for idx, line in enumerate(lines):
        safe = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if idx > 0:
            escaped_ops.append("0 -18 Td")
        escaped_ops.append(f"({safe}) Tj")
    escaped_ops.append("ET")
    stream_data = "\n".join(escaped_ops).encode("latin-1")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(stream_data)} >>\nstream\n".encode("latin-1")
            + stream_data
            + b"\nendstream\nendobj\n"
        ),
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n".encode("latin-1"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("latin-1"))

    pdf.extend(
        (
            f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("latin-1")
    )
    return bytes(pdf)


client = TestClient(app)


def test_health_endpoint():
    res = client.get("/ml/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["indexed_questions"] >= 30


def test_preprocessing_strips_headers_and_segments_questions():
    raw = """
    NATIONAL INSTITUTE OF TECHNOLOGY AGARTALA
    MID TERM EXAMINATION
    Max. Marks: 30
    1. Derive the Nernst equation for electrode potential at 298 K. [10 Marks]
    2. Explain electrochemical corrosion theory and cathodic protection. [10 Marks]
    Page 1 of 1
    """
    cleaned = clean_exam_text(raw)
    assert "NATIONAL INSTITUTE" not in cleaned
    assert "Max. Marks" not in cleaned

    questions = segment_questions(cleaned)
    assert len(questions) == 2
    assert "Nernst equation" in questions[0]
    assert "cathodic protection" in questions[1]


def test_extract_questions_from_uploaded_pdf():
    pdf_bytes = build_valid_pdf_bytes(
        [
            "NIT AGARTALA END TERM EXAMINATION",
            "1. Trace Banker safety algorithm for deadlock avoidance in OS.",
            "2. Compare LRU and Optimal page replacement algorithms.",
        ]
    )
    res = client.post(
        "/ml/extract-questions",
        files={"file": ("os-pyq.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["page_count"] == 1
    assert body["question_count"] == 2
    assert "Banker" in body["questions"][0]


def test_extract_questions_rejects_non_pdf():
    res = client.post(
        "/ml/extract-questions",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert res.status_code == 400


def test_analyze_topics_and_topic_frequency():
    res = client.post(
        "/ml/analyze-topics",
        json={
            "subject": "Operating Systems",
            "year": 2025,
            "questions": [
                "Explain Banker safety algorithm and Coffman deadlock conditions.",
                "Compare LRU page replacement with FIFO Belady anomaly.",
            ],
        },
    )
    assert res.status_code == 200
    preds = res.json()["predictions"]
    assert len(preds) == 2
    assert preds[0]["predicted_topic"] == "CPU Scheduling & Deadlocks"
    assert preds[1]["predicted_topic"] == "Memory Management"

    freq_res = client.get("/ml/topic-frequency?subject=Operating%20Systems")
    assert freq_res.status_code == 200
    freq_body = freq_res.json()
    assert freq_body["total_questions"] >= 6
    assert len(freq_body["topics"]) >= 2


def test_semantic_search_and_metrics():
    res = client.get("/ml/search?q=banker%20algorithm%20deadlock&top_k=3&subject=Operating%20Systems")
    assert res.status_code == 200
    results = res.json()["results"]
    assert len(results) >= 1
    assert results[0]["id"] == "os-2"

    metrics_res = client.get("/ml/metrics")
    assert metrics_res.status_code == 200
    metrics = metrics_res.json()
    assert metrics["classification"]["accuracy"] >= 0.7
    assert metrics["semantic_search"]["mrr"] >= 0.7


def test_extract_metadata_from_pdf_header():
    pdf_bytes = build_valid_pdf_bytes(
        [
            "NATIONAL INSTITUTE OF TECHNOLOGY AGARTALA",
            "B.Tech 3rd Semester Electronics and Instrumentation Engineering",
            "MID TERM EXAMINATION 2024",
            "Subject: Network Theory",
            "1. State and prove Thevenin theorem for linear networks.",
        ]
    )
    res = client.post(
        "/ml/extract-metadata",
        files={"file": ("eie_sem3_nt.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 200
    meta = res.json()["metadata"]
    assert meta["branch"] == "EIE"
    assert meta["semester"] == 3
    assert meta["year"] == 2024
    assert meta["exam_type"] == "Mid Term"
    assert meta["category"] == "PYQ"
    assert meta["subject"] == "Network Theory"


def test_extract_metadata_applies_common_for_first_year():
    pdf_bytes = build_valid_pdf_bytes(
        [
            "NIT AGARTALA END TERM EXAMINATION 2025",
            "1st Semester CSE",
            "Subject: Engineering Chemistry",
            "1. Derive Nernst equation for single electrode potential.",
        ]
    )
    res = client.post(
        "/ml/extract-metadata",
        files={"file": ("chem_end_2025.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 200
    meta = res.json()["metadata"]
    assert meta["branch"] == "Common"
    assert meta["semester"] == 1
    assert meta["year"] == 2025
    assert meta["exam_type"] == "End Term"
    assert meta["subject"] == "Engineering Chemistry"
