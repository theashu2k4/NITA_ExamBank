from difflib import SequenceMatcher
import re

ROMAN_TO_INT = {
    "I": 1,
    "II": 2,
    "III": 3,
    "IV": 4,
    "V": 5,
    "VI": 6,
    "VII": 7,
    "VIII": 8,
}

BRANCH_PATTERNS = [
    ("CSE", [r"\bcomputer\s+science(?:\s+and\s+engineering)?\b", r"\bcse\b", r"\bcs[-\s]?\d{3}\b"]),
    ("ECE", [r"\belectronics\s+and\s+communication(?:\s+engineering)?\b", r"\bece\b", r"\bec[-\s]?\d{3}\b"]),
    ("EIE", [r"\belectronics\s+and\s+instrumentation(?:\s+engineering)?\b", r"\beie\b", r"\bei[-\s]?\d{3}\b"]),
    ("EE", [r"\belectrical\s+engineering\b", r"\bee\b", r"\bee[-\s]?\d{3}\b"]),
    ("CE", [r"\bcivil\s+engineering\b", r"\bce[-\s]?\d{3}\b"]),
    ("ME", [r"\bmechanical\s+engineering\b", r"\bme[-\s]?\d{3}\b"]),
    ("CH", [r"\bchemical\s+engineering\b", r"\bch[-\s]?\d{3}\b"]),
    ("PE", [r"\bproduction\s+engineering\b", r"\bpe[-\s]?\d{3}\b"]),
    ("BE", [r"\bbio[-\s]?engineering\b", r"\bbiotechnology\b", r"\bbe[-\s]?\d{3}\b"]),
]

DEFAULT_SUBJECT_HINTS = [
    {"branch": "Common", "semester": 1, "name": "Engineering Mathematics - II"},
    {"branch": "Common", "semester": 1, "name": "Engineering Chemistry"},
    {"branch": "Common", "semester": 1, "name": "Engineering Physics - II"},
    {"branch": "Common", "semester": 1, "name": "Basic Electrical"},
    {"branch": "Common", "semester": 1, "name": "Basic Electronics"},
    {"branch": "Common", "semester": 1, "name": "Engineering Mechanics"},
    {"branch": "Common", "semester": 1, "name": "Introduction to Programming"},
    {"branch": "CSE", "semester": 3, "name": "Data Structures and Algorithms"},
    {"branch": "CSE", "semester": 4, "name": "Operating Systems"},
    {"branch": "CSE", "semester": 5, "name": "Database Management Systems"},
    {"branch": "CSE", "semester": 5, "name": "Computer Networks"},
    {"branch": "EIE", "semester": 3, "name": "Mathematics III (M-301)"},
    {"branch": "EIE", "semester": 3, "name": "Network Theory"},
    {"branch": "EIE", "semester": 3, "name": "Signals and Systems"},
    {"branch": "EIE", "semester": 4, "name": "Digital Electronics"},
    {"branch": "EIE", "semester": 4, "name": "Sensors and Transducers"},
]


def _detect_category_and_exam(combined: str) -> tuple[str, str]:
    lower = combined.lower()

    if re.search(r"\bmid[\s\-_]*(?:term|sem(?:ester)?)\b", lower):
        return "PYQ", "Mid Term"
    if re.search(r"\bend[\s\-_]*(?:term|sem(?:ester)?)\b", lower):
        return "PYQ", "End Term"
    if re.search(r"\bclass[\s\-_]*test\b|\bct[\s\-_]?\d+\b", lower):
        return "Class Test", "N/A"
    if re.search(r"\blab(?:oratory)?[\s\-_]*manual\b|\bpractical\s+manual\b", lower):
        return "Lab Manual", "N/A"
    if re.search(r"\bassignment\b", lower):
        return "Assignment", "N/A"
    if re.search(r"\b(?:lecture\s+)?notes\b|\bhandwritten\b", lower):
        return "Notes", "N/A"
    if re.search(r"\bexamination\b|\bquestion\s+paper\b|\bmax(?:imum)?\.?\s*marks\b", lower):
        return "PYQ", "N/A"

    return "PYQ", "N/A"


def _detect_year(text: str, filename: str) -> int | None:
    # Prefer years near exam/date headers first, then any valid 2015-2030 year.
    header_slice = text[:800] + "\n" + filename
    for source in (header_slice, text):
        matches = re.findall(r"\b(20(?:1[5-9]|2\d|30))\b", source)
        if matches:
            return int(matches[0])
    return None


def _detect_semester(combined: str) -> int | None:
    patterns = [
        r"\bsem(?:ester)?[\s:\-]*([1-8])(?:st|nd|rd|th)?\b",
        r"\b([1-8])(?:st|nd|rd|th)\s+sem(?:ester)?\b",
        r"\bsem(?:ester)?[\s:\-]*(VIII|VII|VI|IV|V|III|II|I)\b",
        r"\b(VIII|VII|VI|IV|V|III|II|I)\s+sem(?:ester)?\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, combined, re.IGNORECASE)
        if match:
            token = match.group(1).upper()
            if token.isdigit():
                return int(token)
            if token in ROMAN_TO_INT:
                return ROMAN_TO_INT[token]
    return None


def _detect_branch(combined: str, semester: int | None) -> str | None:
    if semester in (1, 2):
        return "Common"

    for branch_code, patterns in BRANCH_PATTERNS:
        for pat in patterns:
            if re.search(pat, combined, re.IGNORECASE):
                return branch_code

    # Also match standalone uppercase branch codes like "CE" only when paired with B.Tech/Branch
    branch_ctx = re.search(
        r"\b(?:branch|dept\.?|department|b\.?\s*tech)\s*[:\-]?\s*(CSE|ECE|EIE|EE|CE|ME|CH|PE|BE)\b",
        combined,
        re.IGNORECASE,
    )
    if branch_ctx:
        return branch_ctx.group(1).upper()

    return None


def _extract_subject_candidate(text: str, filename: str) -> str:
    header_match = re.search(
        r"(?im)^\s*(?:subject|course(?:\s+title|\s+name)?|paper(?:\s+name)?)\s*[:\-]\s*(.+)$",
        text,
    )
    if header_match:
        return re.sub(r"\s+", " ", header_match.group(1)).strip()

    # Fall back to filename stem cleaned of separators and exam/year words
    stem = re.sub(r"\.pdf$", "", filename, flags=re.IGNORECASE)
    stem = re.sub(r"[_\-]+", " ", stem)
    stem = re.sub(
        r"\b(20\d{2}|mid|end|term|sem|semester|pyq|notes|assignment|manual|cse|ece|eie|ee|ce|me|ch|pe|be)\b",
        " ",
        stem,
        flags=re.IGNORECASE,
    )
    return re.sub(r"\s+", " ", stem).strip()


def _tokenize(value: str) -> set[str]:
    return {
        tok
        for tok in re.findall(r"[a-z0-9]+", value.lower())
        if len(tok) >= 2 and tok not in {"and", "for", "the", "of", "to", "in"}
    }


def _match_subject(
    text: str,
    filename: str,
    detected_branch: str | None,
    detected_semester: int | None,
    known_subjects: list[dict],
) -> tuple[str, float, str | None, int | None]:
    candidate = _extract_subject_candidate(text, filename)
    text_lower = (text[:1500] + " " + filename).lower()

    pool = known_subjects or DEFAULT_SUBJECT_HINTS
    if detected_semester is not None:
        sem_pool = [s for s in pool if int(s.get("semester", 0)) == detected_semester]
        if sem_pool:
            pool = sem_pool
    if detected_branch is not None:
        branch_pool = [
            s for s in pool if str(s.get("branch", "")).upper() == detected_branch.upper()
        ]
        if branch_pool:
            pool = branch_pool

    best_entry = None
    best_score = 0.0
    candidate_tokens = _tokenize(candidate)
    text_tokens = _tokenize(text_lower)

    for entry in pool:
        name = str(entry["name"]).strip()
        name_lower = name.lower()
        # Strip course-code suffix like "(M-301)" when matching natural names
        core_name = re.sub(r"\([^)]*\)", "", name_lower).strip()

        score = 0.0
        if name_lower in text_lower or (len(core_name) >= 5 and core_name in text_lower):
            score = 0.96
        else:
            name_tokens = _tokenize(core_name)
            if name_tokens:
                overlap = len(name_tokens & (candidate_tokens or text_tokens)) / len(name_tokens)
                seq_ratio = (
                    SequenceMatcher(None, candidate.lower(), core_name).ratio()
                    if candidate
                    else 0.0
                )
                score = max(overlap * 0.9, seq_ratio * 0.85)

        if score > best_score:
            best_score = score
            best_entry = entry

    if best_entry and best_score >= 0.45:
        return (
            best_entry["name"],
            round(best_score, 2),
            best_entry.get("branch"),
            best_entry.get("semester"),
        )

    return candidate, round(best_score, 2), None, None


def extract_metadata_from_text(
    raw_text: str,
    filename: str = "",
    known_subjects: list[dict] | None = None,
) -> dict:
    """
    Infers branch, semester, subject, category, exam_type, year, and clean title
    from exam PDF header text and filename.
    """
    combined = f"{filename}\n{raw_text[:2000]}"
    category, exam_type = _detect_category_and_exam(combined)
    year = _detect_year(raw_text, filename)
    semester = _detect_semester(combined)
    branch = _detect_branch(combined, semester)

    subject, subject_conf, matched_branch, matched_sem = _match_subject(
        raw_text,
        filename,
        branch,
        semester,
        known_subjects or [],
    )

    if not branch and matched_branch:
        branch = matched_branch
    if not semester and matched_sem:
        semester = matched_sem
    if semester in (1, 2):
        branch = "Common"

    title_parts = [subject or re.sub(r"\.pdf$", "", filename, flags=re.IGNORECASE).strip() or "Academic Resource"]
    detail_parts = []
    if category == "PYQ" and exam_type != "N/A":
        detail_parts.append(exam_type)
    else:
        detail_parts.append(category)
    if year:
        detail_parts.append(str(year))

    title = f"{title_parts[0]} - {' '.join(detail_parts)}".strip()

    return {
        "branch": branch or "",
        "semester": semester,
        "subject": subject,
        "category": category,
        "exam_type": exam_type,
        "year": year,
        "title": title,
        "confidence": {
            "subject": subject_conf,
            "branch": 0.9 if branch else 0.0,
            "semester": 0.9 if semester else 0.0,
            "year": 0.9 if year else 0.0,
        },
    }
