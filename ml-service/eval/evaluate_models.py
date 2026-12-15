"""
Evaluates both ML pipelines in NITA ExamBank:
1. Topic Classifier (TF-IDF + Logistic Regression) on held-out exam questions
2. Semantic Question Search (Sentence Transformers / cosine similarity) on benchmark queries
"""

import json
from pathlib import Path
import sys

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.classifier import TopicClassifier
from app.semantic_search import SemanticSearchEngine


def run_evaluation() -> dict:
    classifier = TopicClassifier()
    search_engine = SemanticSearchEngine()

    cls_metrics = classifier.evaluate()
    search_metrics = search_engine.evaluate(k=3)

    report = {
        "classification": cls_metrics,
        "semantic_search": search_metrics,
    }

    report_path = Path(__file__).resolve().parent / "metrics_report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    results = run_evaluation()
    print("=== NITA ExamBank ML Evaluation Report ===")
    print(json.dumps(results, indent=2))
