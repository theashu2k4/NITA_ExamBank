import { useEffect, useState } from "react";
import {
  analyzePyqQuestions,
  extractPdfQuestions,
  fetchMlMetrics,
  fetchTopicFrequency,
  searchSemanticQuestions,
} from "../api/examBankApi";

const DEMO_QUERIES = [
  "Banker algorithm deadlock avoidance",
  "Nernst equation electrode potential",
  "AVL tree LL and RR rotations",
  "BCNF functional dependencies",
];

export default function MlInsightsPanel({ selectedSubject }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterBySubject, setFilterBySubject] = useState(Boolean(selectedSubject));
  const [searchResults, setSearchResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);

  const [freqSubject, setFreqSubject] = useState(selectedSubject || "");
  const [frequencyData, setFrequencyData] = useState(null);

  const [pdfFile, setPdfFile] = useState(null);
  const [topicPredictions, setTopicPredictions] = useState([]);

  const [metrics, setMetrics] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (selectedSubject) {
      setFreqSubject(selectedSubject);
    }
  }, [selectedSubject]);

  useEffect(() => {
    let ignore = false;
    async function loadInsights() {
      try {
        setError("");
        const [freq, evalMetrics] = await Promise.all([
          fetchTopicFrequency(freqSubject || undefined),
          fetchMlMetrics(),
        ]);
        if (!ignore) {
          setFrequencyData(freq);
          setMetrics(evalMetrics);
        }
      } catch (err) {
        if (!ignore) {
          setError(
            `AI service is offline (${err.message}). Make sure FastAPI is running on port 8000.`
          );
        }
      }
    }
    loadInsights();
    return () => {
      ignore = true;
    };
  }, [freqSubject]);

  async function runSearch(queryText) {
    if (!queryText.trim()) return;
    setBusy(true);
    setError("");
    setHasSearched(true);
    try {
      const data = await searchSemanticQuestions({
        q: queryText.trim(),
        topK: 5,
        subject: filterBySubject && selectedSubject ? selectedSubject : undefined,
      });
      setSearchResults(data.results || []);
    } catch (err) {
      setError(`Search failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  function handleSemanticSearch(e) {
    e.preventDefault();
    runSearch(searchQuery);
  }

  async function handlePdfAnalyze(e) {
    e.preventDefault();
    if (!pdfFile) return;
    setBusy(true);
    setError("");
    try {
      const extracted = await extractPdfQuestions(pdfFile);
      const questions = extracted.questions || [];

      if (questions.length > 0) {
        const analyzed = await analyzePyqQuestions({
          questions,
          subject: selectedSubject || "General",
          year: 2025,
        });
        setTopicPredictions(analyzed.predictions || []);
      } else {
        setTopicPredictions([]);
        setError("No readable text questions were found inside this PDF.");
      }
    } catch (err) {
      setError(`PDF analysis failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  const maxTopicCount =
    frequencyData?.topics?.reduce((m, t) => Math.max(m, t.total_count), 1) || 1;

  return (
    <section>
      <div className="hero">
        <span className="hero-eyebrow">Smart Study Assistant</span>
        <h1>AI PYQ Search &amp; Topic Trends</h1>
        <p>
          Search past exam questions by meaning, inspect high-frequency syllabus
          topics, or classify questions from a PYQ PDF.
        </p>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="ml-grid">
        <div className="ml-card">
          <h3>Semantic Question Search</h3>
          <div className="example-chips">
            {DEMO_QUERIES.map((example) => (
              <button
                key={example}
                type="button"
                className="example-chip"
                onClick={() => {
                  setSearchQuery(example);
                  runSearch(example);
                }}
              >
                {example}
              </button>
            ))}
          </div>

          <form onSubmit={handleSemanticSearch} className="stacked-form">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ask about any topic or question..."
              required
            />
            <div className="results-toolbar">
              {selectedSubject ? (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={filterBySubject}
                    onChange={(e) => setFilterBySubject(e.target.checked)}
                  />
                  Only in {selectedSubject}
                </label>
              ) : (
                <span />
              )}
              <button type="submit" className="primary-btn" disabled={busy}>
                {busy ? "Searching..." : "Search PYQs"}
              </button>
            </div>
          </form>

          {searchResults.length > 0 ? (
            <ul className="ml-results">
              {searchResults.map((item) => (
                <li key={item.id} className="ml-result-item">
                  <div className="ml-result-top">
                    <strong>
                      {item.subject} ({item.year} • {item.exam_type})
                    </strong>
                    <span className="meta-pill year">
                      {Math.round(Math.max(0, item.score) * 100)}% match
                    </span>
                  </div>
                  <div className="ml-topic-tag">{item.topic}</div>
                  <p>{item.question}</p>
                </li>
              ))}
            </ul>
          ) : (
            hasSearched &&
            !busy && (
              <p className="modal-subtitle">No matching questions found for that query.</p>
            )
          )}
        </div>

        <div className="ml-card">
          <div className="panel-header">
            <h3>Topic Frequency by Year</h3>
            <select
              className="compact-select"
              value={freqSubject}
              onChange={(e) => setFreqSubject(e.target.value)}
            >
              <option value="">All Indexed Subjects</option>
              <option value="Engineering Chemistry">Engineering Chemistry</option>
              <option value="Data Structures">Data Structures</option>
              <option value="Operating Systems">Operating Systems</option>
              <option value="Database Management Systems">
                Database Management Systems
              </option>
              <option value="Computer Networks">Computer Networks</option>
            </select>
          </div>

          {frequencyData?.topics?.length ? (
            <div className="freq-list">
              {frequencyData.topics.map((t) => (
                <div key={t.topic}>
                  <div className="freq-label">
                    <span>{t.topic}</span>
                    <span>
                      <strong>{t.total_count}</strong> (
                      {Object.entries(t.yearly_counts)
                        .map(([yr, c]) => `${yr}: ${c}`)
                        .join(", ")}
                      )
                    </span>
                  </div>
                  <div className="freq-bar-bg">
                    <div
                      className="freq-bar-fill"
                      style={{
                        width: `${Math.round((t.total_count / maxTopicCount) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="modal-subtitle">
              Select a subject from the dropdown to inspect historical topic trends.
            </p>
          )}
        </div>
      </div>

      <div className="ml-card ml-upload-card">
        <h3>Analyze a Question Paper PDF</h3>
        <form onSubmit={handlePdfAnalyze} className="results-toolbar">
          <input
            type="file"
            accept="application/pdf,.pdf"
            required
            onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
          />
          <button type="submit" className="primary-btn" disabled={busy || !pdfFile}>
            {busy ? "Analyzing..." : "Extract & Classify PDF"}
          </button>
        </form>

        {topicPredictions.length > 0 ? (
          <ul className="ml-results">
            {topicPredictions.map((pred, idx) => (
              <li key={idx} className="ml-result-item">
                <div className="ml-result-top">
                  <strong>Question {idx + 1}</strong>
                  <span className="meta-pill">
                    {pred.predicted_topic} ({(pred.confidence * 100).toFixed(0)}%)
                  </span>
                </div>
                <p>{pred.question}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="modal-subtitle">
            Upload any text-based PYQ PDF to extract individual questions and predict their syllabus topics.
          </p>
        )}
      </div>

      {metrics && (
        <div className="ml-footer-metrics">
          <span>
            Topic Classifier: TF-IDF + Logistic Regression (Accuracy{" "}
            {(metrics.classification.accuracy * 100).toFixed(0)}%, Macro F1{" "}
            {metrics.classification.macro_f1})
          </span>
          <span>
            Semantic Retrieval: {metrics.semantic_search.backend} (MRR{" "}
            {metrics.semantic_search.mrr})
          </span>
        </div>
      )}
    </section>
  );
}
