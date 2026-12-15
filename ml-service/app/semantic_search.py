import os
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from .sample_dataset import SAMPLE_PYQ_RECORDS, SEMANTIC_SEARCH_BENCHMARK


class SemanticSearchEngine:
    """
    Semantic question search over PYQs using Sentence Transformers embeddings
    (all-MiniLM-L6-v2) and cosine similarity. Falls back to L2-normalized TF-IDF
    vectors only if sentence-transformers is unavailable or disabled in offline mode.
    """

    def __init__(
        self,
        records: list[dict] | None = None,
        model_name: str = "all-MiniLM-L6-v2",
    ):
        self.model_name = model_name
        self.records: list[dict] = []
        self.embeddings: np.ndarray | None = None
        self.backend = "uninitialized"
        self._st_model = None
        self._tfidf: TfidfVectorizer | None = None

        self._init_encoder()
        self.index_records(records or SAMPLE_PYQ_RECORDS)

    def _init_encoder(self) -> None:
        force_lightweight = os.environ.get("USE_LIGHTWEIGHT_EMBEDDER") == "1"
        if not force_lightweight:
            try:
                from sentence_transformers import SentenceTransformer

                self._st_model = SentenceTransformer(self.model_name)
                self.backend = f"sentence-transformers/{self.model_name}"
                return
            except Exception as exc:
                print(
                    f"[ml-service] SentenceTransformer load skipped ({exc}); "
                    "using L2-normalized TF-IDF fallback."
                )

        self._tfidf = TfidfVectorizer(
            lowercase=True,
            stop_words="english",
            ngram_range=(1, 2),
            sublinear_tf=True,
        )
        self.backend = "tfidf-cosine-fallback"

    def index_records(self, records: list[dict]) -> None:
        self.records = list(records)
        if not self.records:
            self.embeddings = np.zeros((0, 1), dtype=np.float32)
            return

        corpus = [
            f"{r.get('subject', '')} {r.get('topic', '')} {r['question']}".strip()
            for r in self.records
        ]

        if self._st_model is not None:
            vecs = self._st_model.encode(
                corpus,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
            self.embeddings = np.asarray(vecs, dtype=np.float32)
        else:
            matrix = self._tfidf.fit_transform(corpus).toarray().astype(np.float32)
            norms = np.linalg.norm(matrix, axis=1, keepdims=True)
            norms[norms == 0] = 1.0
            self.embeddings = matrix / norms

    def _encode_query(self, query: str) -> np.ndarray:
        if self._st_model is not None:
            vec = self._st_model.encode(
                [query],
                normalize_embeddings=True,
                show_progress_bar=False,
            )[0]
            return np.asarray(vec, dtype=np.float32)

        vec = self._tfidf.transform([query]).toarray().astype(np.float32)[0]
        norm = float(np.linalg.norm(vec))
        return vec / norm if norm > 0 else vec

    def search(
        self,
        query: str,
        top_k: int = 5,
        subject: str | None = None,
    ) -> list[dict]:
        cleaned = query.strip()
        if not cleaned or not self.records or self.embeddings is None:
            return []

        q_vec = self._encode_query(cleaned)
        scores = self.embeddings @ q_vec

        ranked_indices = np.argsort(scores)[::-1]
        results = []

        for idx in ranked_indices:
            rec = self.records[int(idx)]
            if subject and rec["subject"].lower() != subject.lower():
                continue

            results.append(
                {
                    "id": rec["id"],
                    "subject": rec["subject"],
                    "year": rec["year"],
                    "exam_type": rec.get("exam_type", "PYQ"),
                    "topic": rec["topic"],
                    "question": rec["question"],
                    "score": round(float(scores[int(idx)]), 4),
                }
            )
            if len(results) >= top_k:
                break

        return results

    def evaluate(self, k: int = 3) -> dict:
        reciprocal_ranks = []
        precision_scores = []
        hit_count = 0

        for case in SEMANTIC_SEARCH_BENCHMARK:
            expected = set(case["expected_ids"])
            hits = self.search(
                case["query"],
                top_k=k,
                subject=case.get("subject"),
            )
            retrieved_ids = [item["id"] for item in hits]

            relevant_in_top_k = sum(1 for rid in retrieved_ids if rid in expected)
            precision_scores.append(relevant_in_top_k / max(1, min(k, len(expected))))
            if relevant_in_top_k > 0:
                hit_count += 1

            rr = 0.0
            for rank, rid in enumerate(retrieved_ids, start=1):
                if rid in expected:
                    rr = 1.0 / rank
                    break
            reciprocal_ranks.append(rr)

        n = len(SEMANTIC_SEARCH_BENCHMARK)
        return {
            "backend": self.backend,
            "benchmark_queries": n,
            "top_k": k,
            f"hit_rate_at_{k}": round(hit_count / max(1, n), 4),
            f"precision_at_{k}": round(float(np.mean(precision_scores)), 4),
            "mrr": round(float(np.mean(reciprocal_ranks)), 4),
        }
