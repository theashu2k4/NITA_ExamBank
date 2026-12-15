import { useEffect, useState } from "react";
import {
  analyzePyqQuestions,
  extractPdfQuestions,
  fetchMlMetrics,
  fetchTopicFrequency,
  searchSemanticQuestions,
} from "../api/examBankApi";

export default function MlInsightsPanel({ selectedSubject }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterBySubject, setFilterBySubject] = useState(Boolean(selectedSubject));
  const [searchResults, setSearchResults] = useState([]);
  const [searchBackend, setSearchBackend] = useState("");

  const [freqSubject, setFreqSubject] = useState(selectedSubject || "");
  const [frequencyData, setFrequencyData] = useState(null);

  const [pdfFile, setPdfFile] = useState(null);
  const [extractedQuestions, setExtractedQuestions] = useState([]);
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
            `ML service unreachable (${err.message}). Start FastAPI on port 8000 (uvicorn app.main:app --port 8000).`
          );
        }
      }
    }
    loadInsights();
    return () => {
      ignore = true;
    };
  }, [freqSubject]);

  async function handleSemanticSearch(e) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setBusy(true);
    setError("");
    try {
      const data = await searchSemanticQuestions({
        q: searchQuery.trim(),
        topK: 5,
        subject: filterBySubject && selectedSubject ? selectedSubject : undefined,
      });
      setSearchResults(data.results || []);
      setSearchBackend(data.backend || "");
    } catch (err) {
      setError(`Semantic search failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handlePdfAnalyze(e) {
    e.preventDefault();
    if (!pdfFile) return;
    setBusy(true);
    setError("");
    try {
      const extracted = await extractPdfQuestions(pdfFile);
      const questions = extracted.questions || [];
      setExtractedQuestions(questions);

      if (questions.length > 0) {
        const analyzed = await analyzePyqQuestions({
          questions,
          subject: selectedSubject || "General",
          year: 2025,
        });
        setTopicPredictions(analyzed.predictions || []);
      } else {
        setTopicPredictions([]);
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
    <section className="ml-panel">
      <div className="admin-header">
        <h2>PYQ Intelligence &amp; Semantic Search (FastAPI ML)</h2>
        {metrics && (
          <span className="version-badge">
            Classifier Acc: {(metrics.classification.accuracy * 100).toFixed(0)}% |
            Search MRR: {metrics.semantic_search.mrr}
          </span>
        )}
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="ml-grid">
        <div className="ml-card">
          <h3>Semantic Question Search</h3>
          <form onSubmit={handleSemanticSearch} className="stacked-form">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g., how does banker algorithm avoid deadlock"
              required
            />
            <div className="search-row">
              {selectedSubject && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={filterBySubject}
                    onChange={(e) => setFilterBySubject(e.target.checked)}
                  />{" "}
                  Restrict to {selectedSubject}
                </label>
              )}
              <button type="submit" className="primary-btn" disabled={busy}>
                Search
              </button>
            </div>
          </form>

          {searchBackend && (
            <p className="ml-meta">Encoder: {searchBackend}</p>
          )}

          {searchResults.length > 0 && (
            <ul className="ml-results">
              {searchResults.map((item) => (
                <li key={item.id} className="ml-result-item">
                  <div className="ml-result-top">
                    <strong>
                      {item.subject} ({item.year} • {item.exam_type})
                    </strong>
                    <span className="source-badge">
                      Score: {item.score.toFixed(3)}
                    </span>
                  </div>
                  <div className="ml-topic-tag">Topic: {item.topic}</div>
                  <p>{item.question}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="ml-card">
          <div className="modal-header">
            <h3>Historical Topic Frequency</h3>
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
                <div key={t.topic} className="freq-row">
                  <div className="freq-label">
                    <span>{t.topic}</span>
                    <span>
                      {t.total_count} (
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
            <p className="status-message">
              No topic-frequency records match this subject yet.
            </p>
          )}
        </div>
      </div>

      <div className="ml-card ml-upload-card">
        <h3>Extract &amp; Classify Questions From a PYQ PDF</h3>
        <form onSubmit={handlePdfAnalyze} className="search-row">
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
                  <strong>Q{idx + 1}</strong>
                  <span className="source-badge">
                    {pred.predicted_topic} ({(pred.confidence * 100).toFixed(1)}%)
                  </span>
                </div>
                <p>{pred.question}</p>
              </li>
            ))}
          </ul>
        ) : (
          extractedQuestions.length === 0 && (
            <p className="ml-meta">
              Upload any text-based PYQ PDF to strip exam headers, segment questions,
              and predict syllabus topics.
            </p>
          )
        )}
      </div>
    </section>
  );
}
