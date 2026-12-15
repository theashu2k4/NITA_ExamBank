from io import BytesIO
from pypdf import PdfReader


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> dict:
    """Extracts raw text page-by-page from PDF bytes using pypdf."""
    if not pdf_bytes:
        raise ValueError("Uploaded PDF file is empty.")

    try:
        reader = PdfReader(BytesIO(pdf_bytes))
    except Exception as exc:
        raise ValueError(f"Could not parse PDF file: {exc}") from exc

    pages_text = []
    for page in reader.pages:
        text = page.extract_text() or ""
        if text.strip():
            pages_text.append(text)

    combined = "\n".join(pages_text).strip()
    return {
        "page_count": len(reader.pages),
        "raw_text": combined,
    }
