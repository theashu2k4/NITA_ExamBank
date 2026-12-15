from collections import defaultdict
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import Pipeline

from .sample_dataset import CLASSIFICATION_EVAL_SET, SAMPLE_PYQ_RECORDS


class TopicClassifier:
    """
    Supervised TF-IDF + Logistic Regression classifier for mapping PYQ questions
    to syllabus topics and aggregating historical topic frequency.
    """

    def __init__(self, records: list[dict] | None = None):
        self.records = list(records or SAMPLE_PYQ_RECORDS)
        self.pipeline = Pipeline(
            [
                (
                    "tfidf",
                    TfidfVectorizer(
                        lowercase=True,
                        stop_words="english",
                        ngram_range=(1, 2),
                        sublinear_tf=True,
                    ),
                ),
                (
                    "clf",
                    LogisticRegression(
                        C=4.0,
                        max_iter=1000,
                        random_state=42,
                    ),
                ),
            ]
        )
        self._fit()

    def _fit(self) -> None:
        texts = [r["question"] for r in self.records]
        labels = [r["topic"] for r in self.records]
        self.pipeline.fit(texts, labels)
        self.classes_ = list(self.pipeline.classes_)

    def predict(self, questions: list[str], top_k: int = 3) -> list[dict]:
        if not questions:
            return []

        probs = self.pipeline.predict_proba(questions)
        results = []

        for question, row_probs in zip(questions, probs):
            ranked_indices = row_probs.argsort()[::-1]
            best_idx = int(ranked_indices[0])
            top_predictions = [
                {
                    "topic": self.classes_[int(i)],
                    "confidence": round(float(row_probs[int(i)]), 4),
                }
                for i in ranked_indices[:top_k]
            ]

            results.append(
                {
                    "question": question,
                    "predicted_topic": self.classes_[best_idx],
                    "confidence": round(float(row_probs[best_idx]), 4),
                    "top_predictions": top_predictions,
                }
            )

        return results

    def add_records(self, new_records: list[dict]) -> None:
        self.records.extend(new_records)

    def get_topic_frequency(self, subject: str | None = None) -> dict:
        filtered = (
            [r for r in self.records if r["subject"].lower() == subject.lower()]
            if subject
            else self.records
        )

        topic_counts: dict[str, int] = defaultdict(int)
        by_year: dict[str, dict[int, int]] = defaultdict(lambda: defaultdict(int))

        for record in filtered:
            topic = record["topic"]
            year = int(record["year"])
            topic_counts[topic] += 1
            by_year[topic][year] += 1

        topics_sorted = sorted(
            topic_counts.items(),
            key=lambda item: (-item[1], item[0]),
        )

        breakdown = [
            {
                "topic": topic,
                "total_count": count,
                "yearly_counts": {
                    str(yr): cnt for yr, cnt in sorted(by_year[topic].items())
                },
            }
            for topic, count in topics_sorted
        ]

        return {
            "subject": subject or "All Subjects",
            "total_questions": len(filtered),
            "topics": breakdown,
        }

    def evaluate(self) -> dict:
        eval_texts = [text for text, _ in CLASSIFICATION_EVAL_SET]
        y_true = [label for _, label in CLASSIFICATION_EVAL_SET]
        y_pred = list(self.pipeline.predict(eval_texts))

        acc = float(accuracy_score(y_true, y_pred))
        macro_f1 = float(f1_score(y_true, y_pred, average="macro", zero_division=0))
        weighted_f1 = float(
            f1_score(y_true, y_pred, average="weighted", zero_division=0)
        )

        return {
            "model": "TF-IDF (1-2 ngrams) + LogisticRegression",
            "train_samples": len(self.records),
            "eval_samples": len(eval_texts),
            "num_classes": len(self.classes_),
            "accuracy": round(acc, 4),
            "macro_f1": round(macro_f1, 4),
            "weighted_f1": round(weighted_f1, 4),
        }
