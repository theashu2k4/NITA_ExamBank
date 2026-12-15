import re

# Common exam-paper boilerplate patterns (headers, marks, instructions, page footers).
BOILERPLATE_PATTERNS = [
    re.compile(r"(?im)^.*national institute of technology.*$"),
    re.compile(r"(?im)^.*nit agartala.*$"),
    re.compile(r"(?im)^.*(mid|end)[- ]?term examination.*$"),
    re.compile(r"(?im)^.*time\s*:\s*.*hours?.*$"),
    re.compile(r"(?im)^.*max(?:imum)?\.?\s*marks\s*[:\-]?\s*\d+.*$"),
    re.compile(r"(?im)^.*page\s+\d+\s*(of|/)\s*\d+.*$"),
    re.compile(r"(?im)^.*answer any.*questions.*$"),
]

INLINE_MARKS_PATTERN = re.compile(r"\[?\(?\b\d+\s*(?:marks?|m)\b\)?\]?", re.IGNORECASE)
TRAILING_MARKS_BRACKET = re.compile(r"\[\s*\d+(?:\s*\+\s*\d+)*\s*\]")
QUESTION_SPLIT_PATTERN = re.compile(
    r"(?m)(?:^|\n)\s*(?:Q(?:uestion)?\.?\s*\d+|\d+\s*[.)])\s+"
)


def clean_exam_text(raw_text: str) -> str:
    """Removes exam headers, marks tags, and normalizes whitespace."""
    text = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    for pattern in BOILERPLATE_PATTERNS:
        text = pattern.sub("", text)

    text = INLINE_MARKS_PATTERN.sub("", text)
    text = TRAILING_MARKS_BRACKET.sub("", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def normalize_question_text(question: str) -> str:
    """Normalizes a single question string for ML classification & embedding."""
    cleaned = re.sub(r"\s+", " ", question).strip()
    cleaned = re.sub(r"^(?:Q(?:uestion)?\.?\s*\d+|\d+\s*[.)])\s*", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


def segment_questions(cleaned_text: str, min_length: int = 18) -> list[str]:
    """Splits cleaned exam text into individual candidate questions."""
    if not cleaned_text:
        return []

    parts = QUESTION_SPLIT_PATTERN.split(cleaned_text)
    questions = []
    for part in parts:
        normalized = normalize_question_text(part)
        if len(normalized) >= min_length:
            questions.append(normalized)

    # Fallback: split by non-empty lines if no numbered markers were found.
    if not questions:
        for line in cleaned_text.split("\n"):
            normalized = normalize_question_text(line)
            if len(normalized) >= min_length:
                questions.append(normalized)

    return questions
