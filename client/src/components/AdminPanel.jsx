import { useEffect, useRef, useState } from "react";
import {
  createResource,
  createSubject,
  deleteSubject,
  extractPdfMetadata,
  fetchAllV2Subjects,
  fetchV2Subjects,
  updateResource,
  updateSubject,
} from "../api/examBankApi";

export default function AdminPanel({
  token,
  branches,
  categories,
  editingResource,
  onClearEdit,
  onDataChanged,
}) {
  const [activeTab, setActiveTab] = useState("resources"); // 'resources' | 'bulk' | 'subjects'
  const [allSubjects, setAllSubjects] = useState([]);

  // Single Resource form state
  const [resBranch, setResBranch] = useState("CSE");
  const [resSemester, setResSemester] = useState("1");
  const [resSubjects, setResSubjects] = useState([]);
  const [resSubject, setResSubject] = useState("");
  const [resCategory, setResCategory] = useState("PYQ");
  const [resTitle, setResTitle] = useState("");
  const [resExamType, setResExamType] = useState("N/A");
  const [resYear, setResYear] = useState("");
  const [storageMode, setStorageMode] = useState("upload");
  const [resUrl, setResUrl] = useState("");
  const [resFile, setResFile] = useState(null);
  const [extractingSingle, setExtractingSingle] = useState(false);
  const pendingDetectedSubjectRef = useRef("");

  // Bulk PDF Auto-Upload state
  const [bulkItems, setBulkItems] = useState([]);
  const [extractingBulk, setExtractingBulk] = useState(false);
  const [uploadingBulk, setUploadingBulk] = useState(false);

  // Subject management state
  const [subBranch, setSubBranch] = useState("CSE");
  const [subSemester, setSubSemester] = useState("1");
  const [subName, setSubName] = useState("");
  const [subCode, setSubCode] = useState("");
  const [managedSubjects, setManagedSubjects] = useState([]);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  async function refreshCatalog() {
    try {
      const data = await fetchAllV2Subjects();
      setAllSubjects(data.subjects || []);
    } catch {
      setAllSubjects([]);
    }
  }

  useEffect(() => {
    refreshCatalog();
  }, []);

  useEffect(() => {
    if (!editingResource) return;
    setActiveTab("resources");
    setResBranch(editingResource.branch === "Common" ? "CSE" : editingResource.branch);
    setResSemester(String(editingResource.semester));
    pendingDetectedSubjectRef.current = editingResource.subject;
    setResSubject(editingResource.subject);
    setResCategory(editingResource.category);
    setResTitle(editingResource.title);
    setResExamType(editingResource.examType || "N/A");
    setResYear(editingResource.year ? String(editingResource.year) : "");
    setStorageMode(editingResource.storageType === "upload" ? "upload" : "drive");
    setResUrl(editingResource.storageType === "drive" ? editingResource.url : "");
    setResFile(null);
    setFeedback({ type: "", text: "" });
  }, [editingResource]);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const data = await fetchV2Subjects(resBranch, resSemester);
        if (!ignore) {
          const list = data.subjects || [];
          setResSubjects(list);

          if (pendingDetectedSubjectRef.current) {
            setResSubject(pendingDetectedSubjectRef.current);
            pendingDetectedSubjectRef.current = "";
          } else if (!editingResource && list.length) {
            setResSubject((prev) => (list.includes(prev) ? prev : list[0]));
          } else if (!editingResource) {
            setResSubject("");
          }
        }
      } catch {
        if (!ignore) setResSubjects([]);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [resBranch, resSemester, editingResource]);

  async function loadManagedSubjects(branch = subBranch, semester = subSemester) {
    try {
      const data = await fetchV2Subjects(branch, semester);
      setManagedSubjects(data.subjectDetails || []);
    } catch {
      setManagedSubjects([]);
    }
  }

  useEffect(() => {
    loadManagedSubjects(subBranch, subSemester);
  }, [subBranch, subSemester]);

  async function ensureSubjectExists(branchCode, semesterNum, subjectName) {
    const targetBranch =
      Number(semesterNum) <= 2 ? "Common" : branchCode;
    const exists = allSubjects.some(
      (s) =>
        s.branch === targetBranch &&
        Number(s.semester) === Number(semesterNum) &&
        s.name.toLowerCase() === subjectName.trim().toLowerCase()
    );
    if (exists) return;

    try {
      await createSubject(
        {
          branch: targetBranch,
          semester: Number(semesterNum),
          name: subjectName.trim(),
        },
        token
      );
      await refreshCatalog();
    } catch (err) {
      if (err.status !== 409) {
        throw err;
      }
    }
  }

  async function handleSinglePdfSelected(file) {
    setResFile(file);
    if (!file || editingResource) return;

    setExtractingSingle(true);
    setFeedback({ type: "", text: "" });
    try {
      const result = await extractPdfMetadata(file, allSubjects);
      const meta = result.metadata || {};

      if (meta.semester) {
        setResSemester(String(meta.semester));
      }
      if (meta.branch) {
        setResBranch(meta.branch === "Common" ? "CSE" : meta.branch);
      }
      if (meta.subject) {
        pendingDetectedSubjectRef.current = meta.subject;
        setResSubject(meta.subject);
      }
      if (meta.category && categories.includes(meta.category)) {
        setResCategory(meta.category);
      }
      if (meta.exam_type) {
        setResExamType(meta.exam_type);
      }
      if (meta.year) {
        setResYear(String(meta.year));
      }
      if (meta.title) {
        setResTitle(meta.title);
      }

      setFeedback({
        type: "success",
        text: "AI auto-filled branch, semester, subject, year & exam type from the PDF. Review and click Save Resource.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: `Auto-fill skipped (${err.message}). You can still fill the fields manually.`,
      });
    } finally {
      setExtractingSingle(false);
    }
  }

  async function handleResourceSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ type: "", text: "" });

    try {
      if (!editingResource && resSubject.trim()) {
        await ensureSubjectExists(resBranch, resSemester, resSubject.trim());
      }

      if (storageMode === "upload") {
        const formData = new FormData();
        if (!editingResource) {
          formData.append("branch", resBranch);
          formData.append("semester", resSemester);
          formData.append("subject", resSubject.trim());
        }
        formData.append("category", resCategory);
        formData.append("title", resTitle);
        formData.append("examType", resExamType);
        if (resYear) formData.append("year", resYear);
        if (resFile) formData.append("file", resFile);

        if (editingResource) {
          await updateResource(editingResource._id, formData, token);
          setFeedback({ type: "success", text: "Resource updated successfully." });
          onClearEdit();
        } else {
          await createResource(formData, token);
          setFeedback({ type: "success", text: "PDF resource uploaded and saved." });
        }
      } else {
        const payload = {
          ...(editingResource
            ? {}
            : {
                branch: resBranch,
                semester: Number(resSemester),
                subject: resSubject.trim(),
              }),
          category: resCategory,
          title: resTitle,
          examType: resExamType,
          year: resYear ? Number(resYear) : undefined,
          url: resUrl,
        };

        if (editingResource) {
          await updateResource(editingResource._id, payload, token);
          setFeedback({ type: "success", text: "Resource updated successfully." });
          onClearEdit();
        } else {
          await createResource(payload, token);
          setFeedback({ type: "success", text: "Drive resource saved." });
        }
      }

      setResTitle("");
      setResUrl("");
      setResFile(null);
      await refreshCatalog();
      onDataChanged();
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkFilesSelected(fileList) {
    const files = Array.from(fileList || []).filter((f) =>
      f.name.toLowerCase().endsWith(".pdf")
    );
    if (files.length === 0) return;

    setExtractingBulk(true);
    setFeedback({ type: "", text: "" });

    const nextItems = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const res = await extractPdfMetadata(file, allSubjects);
        const meta = res.metadata || {};
        nextItems.push({
          id: `${Date.now()}-${i}-${file.name}`,
          file,
          branch: meta.branch === "Common" ? "CSE" : meta.branch || "CSE",
          semester: String(meta.semester || 1),
          subject: meta.subject || "",
          category: meta.category || "PYQ",
          examType: meta.exam_type || "N/A",
          year: meta.year ? String(meta.year) : "",
          title: meta.title || file.name.replace(/\.pdf$/i, ""),
          status: "ready",
          message: "",
        });
      } catch (err) {
        nextItems.push({
          id: `${Date.now()}-${i}-${file.name}`,
          file,
          branch: "CSE",
          semester: "1",
          subject: "",
          category: "PYQ",
          examType: "N/A",
          year: "",
          title: file.name.replace(/\.pdf$/i, ""),
          status: "error",
          message: err.message,
        });
      }
    }

    setBulkItems(nextItems);
    setExtractingBulk(false);
  }

  function updateBulkRow(id, field, value) {
    setBulkItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  }

  function removeBulkRow(id) {
    setBulkItems((prev) => prev.filter((row) => row.id !== id));
  }

  async function handleBulkUploadAll() {
    if (bulkItems.length === 0) return;
    setUploadingBulk(true);
    setFeedback({ type: "", text: "" });

    let successCount = 0;
    let failCount = 0;

    for (const row of bulkItems) {
      if (row.status === "uploaded") continue;
      if (!row.subject.trim() || !row.title.trim()) {
        failCount++;
        updateBulkRow(row.id, "status", "error");
        updateBulkRow(row.id, "message", "Subject and title are required.");
        continue;
      }

      updateBulkRow(row.id, "status", "uploading");
      try {
        await ensureSubjectExists(row.branch, row.semester, row.subject);

        const formData = new FormData();
        formData.append("branch", row.branch);
        formData.append("semester", row.semester);
        formData.append("subject", row.subject.trim());
        formData.append("category", row.category);
        formData.append("title", row.title.trim());
        formData.append("examType", row.examType);
        if (row.year) formData.append("year", row.year);
        formData.append("file", row.file);

        await createResource(formData, token);
        updateBulkRow(row.id, "status", "uploaded");
        updateBulkRow(row.id, "message", "Saved");
        successCount++;
      } catch (err) {
        updateBulkRow(row.id, "status", "error");
        updateBulkRow(row.id, "message", err.message);
        failCount++;
      }
    }

    await refreshCatalog();
    onDataChanged();
    setUploadingBulk(false);
    setFeedback({
      type: failCount > 0 ? "error" : "success",
      text: `Bulk upload finished: ${successCount} uploaded, ${failCount} failed.`,
    });
  }

  async function handleCreateSubject(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      await createSubject(
        {
          branch: subBranch,
          semester: Number(subSemester),
          name: subName,
          code: subCode,
        },
        token
      );
      setSubName("");
      setSubCode("");
      setFeedback({ type: "success", text: "Subject added successfully." });
      await Promise.all([loadManagedSubjects(subBranch, subSemester), refreshCatalog()]);
      onDataChanged();
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameSubject(sub) {
    const nextName = window.prompt("Enter updated subject name:", sub.name);
    if (!nextName || nextName.trim() === sub.name) return;

    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      await updateSubject(sub._id, { name: nextName.trim() }, token);
      setFeedback({ type: "success", text: "Subject renamed." });
      await Promise.all([loadManagedSubjects(subBranch, subSemester), refreshCatalog()]);
      onDataChanged();
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSubject(sub) {
    setBusy(true);
    setFeedback({ type: "", text: "" });
    try {
      await deleteSubject(sub._id, { force: false }, token);
      setFeedback({ type: "success", text: `Deleted subject "${sub.name}".` });
      await Promise.all([loadManagedSubjects(subBranch, subSemester), refreshCatalog()]);
      onDataChanged();
    } catch (err) {
      if (err.status === 400 && window.confirm(`${err.message}\n\nForce delete anyway?`)) {
        try {
          await deleteSubject(sub._id, { force: true }, token);
          setFeedback({
            type: "success",
            text: `Deleted "${sub.name}" and its attached resources.`,
          });
          await Promise.all([loadManagedSubjects(subBranch, subSemester), refreshCatalog()]);
          onDataChanged();
        } catch (forceErr) {
          setFeedback({ type: "error", text: forceErr.message });
        }
      } else {
        setFeedback({ type: "error", text: err.message });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="hero">
        <span className="hero-eyebrow">Admin Workspace</span>
        <h1>Manage Subjects &amp; Academic Resources</h1>
        <p>
          Upload PDFs with AI auto-fill (single or bulk), link Google Drive files,
          or manage curriculum subjects.
        </p>
      </div>

      <div className="panel-card">
        <div className="panel-header">
          <h2>
            {activeTab === "resources"
              ? editingResource
                ? "Edit Resource"
                : "Upload / Link Resource"
              : activeTab === "bulk"
                ? "Bulk PDF Auto-Upload"
                : "Manage Subjects"}
          </h2>
          <div className="nav-tabs">
            <button
              type="button"
              className={`nav-tab ${activeTab === "resources" ? "active" : ""}`}
              onClick={() => setActiveTab("resources")}
            >
              {editingResource ? "Edit Resource" : "Single Upload / Link"}
            </button>
            {!editingResource && (
              <button
                type="button"
                className={`nav-tab ${activeTab === "bulk" ? "active" : ""}`}
                onClick={() => setActiveTab("bulk")}
              >
                Bulk PDF Auto-Upload
              </button>
            )}
            <button
              type="button"
              className={`nav-tab ${activeTab === "subjects" ? "active" : ""}`}
              onClick={() => setActiveTab("subjects")}
            >
              Manage Subjects
            </button>
          </div>
        </div>

        {feedback.text && (
          <div className={feedback.type === "error" ? "error-banner" : "success-banner"}>
            {feedback.text}
          </div>
        )}

        {activeTab === "resources" && (
          <form onSubmit={handleResourceSubmit} className="stacked-form">
            <div className="form-row">
              <div className="form-field">
                <label>Source Type</label>
                <div className="segmented-control" style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    className={`segmented-btn ${storageMode === "upload" ? "active" : ""}`}
                    onClick={() => setStorageMode("upload")}
                  >
                    Upload PDF (AI Auto-Fill)
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${storageMode === "drive" ? "active" : ""}`}
                    onClick={() => setStorageMode("drive")}
                  >
                    Google Drive URL
                  </button>
                </div>
              </div>
              <div className="form-field">
                {storageMode === "upload" ? (
                  <>
                    <label htmlFor="adminResFile">
                      PDF File {extractingSingle ? "(Reading metadata...)" : "(auto-fills fields below)"}
                    </label>
                    <input
                      id="adminResFile"
                      type="file"
                      accept="application/pdf,.pdf"
                      required={!editingResource}
                      onChange={(e) => handleSinglePdfSelected(e.target.files?.[0] || null)}
                    />
                  </>
                ) : (
                  <>
                    <label htmlFor="adminResUrl">Resource URL</label>
                    <input
                      id="adminResUrl"
                      type="url"
                      required={!editingResource || storageMode === "drive"}
                      value={resUrl}
                      onChange={(e) => setResUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                    />
                  </>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label htmlFor="adminResBranch">Branch</label>
                <select
                  id="adminResBranch"
                  value={resBranch}
                  disabled={Boolean(editingResource)}
                  onChange={(e) => setResBranch(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="adminResSem">Semester</label>
                <select
                  id="adminResSem"
                  value={resSemester}
                  disabled={Boolean(editingResource)}
                  onChange={(e) => setResSemester(e.target.value)}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                    <option key={sem} value={sem}>
                      Sem {sem}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="adminResSubject">Subject</label>
                <input
                  id="adminResSubject"
                  type="text"
                  list="adminSubjectOptions"
                  required
                  disabled={Boolean(editingResource)}
                  value={resSubject}
                  onChange={(e) => setResSubject(e.target.value)}
                  placeholder="Pick or type subject name"
                />
                <datalist id="adminSubjectOptions">
                  {resSubjects.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label htmlFor="adminResCat">Category</label>
                <select
                  id="adminResCat"
                  value={resCategory}
                  onChange={(e) => setResCategory(e.target.value)}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="adminResExam">Exam Type</label>
                <select
                  id="adminResExam"
                  value={resExamType}
                  onChange={(e) => setResExamType(e.target.value)}
                >
                  <option value="N/A">N/A</option>
                  <option value="Mid Term">Mid Term</option>
                  <option value="End Term">End Term</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="adminResYear">Year (Optional)</label>
                <input
                  id="adminResYear"
                  type="number"
                  min={2000}
                  max={2100}
                  value={resYear}
                  onChange={(e) => setResYear(e.target.value)}
                  placeholder="2025"
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="adminResTitle">Resource Title</label>
              <input
                id="adminResTitle"
                type="text"
                required
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="e.g., Network Theory - Mid Term 2024"
              />
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="primary-btn"
                disabled={busy || extractingSingle}
              >
                {busy
                  ? "Saving..."
                  : editingResource
                    ? "Update Resource"
                    : "Save Resource"}
              </button>
              {editingResource && (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={onClearEdit}
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        )}

        {activeTab === "bulk" && (
          <div className="stacked-form">
            <div className="form-field">
              <label htmlFor="bulkPdfInput">
                Select Multiple PDFs (AI reads Branch, Semester, Subject, Year &amp; Exam Type for every file)
              </label>
              <input
                id="bulkPdfInput"
                type="file"
                accept="application/pdf,.pdf"
                multiple
                onChange={(e) => handleBulkFilesSelected(e.target.files)}
              />
            </div>

            {extractingBulk && (
              <p className="modal-subtitle">
                Extracting metadata from PDFs with AI... please wait.
              </p>
            )}

            {bulkItems.length > 0 && (
              <>
                <div className="bulk-table-wrap">
                  <table className="bulk-table">
                    <thead>
                      <tr>
                        <th>File</th>
                        <th>Branch</th>
                        <th>Sem</th>
                        <th>Subject</th>
                        <th>Category</th>
                        <th>Exam</th>
                        <th>Year</th>
                        <th>Title</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {bulkItems.map((row) => (
                        <tr key={row.id}>
                          <td className="bulk-filename">{row.file.name}</td>
                          <td>
                            <select
                              value={row.branch}
                              disabled={row.status === "uploaded"}
                              onChange={(e) => updateBulkRow(row.id, "branch", e.target.value)}
                            >
                              {branches.map((b) => (
                                <option key={b.code} value={b.code}>
                                  {b.code}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <select
                              value={row.semester}
                              disabled={row.status === "uploaded"}
                              onChange={(e) => updateBulkRow(row.id, "semester", e.target.value)}
                            >
                              {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                                <option key={sem} value={sem}>
                                  {sem}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              type="text"
                              value={row.subject}
                              disabled={row.status === "uploaded"}
                              onChange={(e) => updateBulkRow(row.id, "subject", e.target.value)}
                              placeholder="Subject name"
                            />
                          </td>
                          <td>
                            <select
                              value={row.category}
                              disabled={row.status === "uploaded"}
                              onChange={(e) => updateBulkRow(row.id, "category", e.target.value)}
                            >
                              {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <select
                              value={row.examType}
                              disabled={row.status === "uploaded"}
                              onChange={(e) => updateBulkRow(row.id, "examType", e.target.value)}
                            >
                              <option value="N/A">N/A</option>
                              <option value="Mid Term">Mid Term</option>
                              <option value="End Term">End Term</option>
                            </select>
                          </td>
                          <td>
                            <input
                              type="number"
                              value={row.year}
                              disabled={row.status === "uploaded"}
                              onChange={(e) => updateBulkRow(row.id, "year", e.target.value)}
                              style={{ width: 78 }}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={row.title}
                              disabled={row.status === "uploaded"}
                              onChange={(e) => updateBulkRow(row.id, "title", e.target.value)}
                            />
                          </td>
                          <td>
                            <span className={`meta-pill ${row.status === "uploaded" ? "year" : ""}`}>
                              {row.message || row.status}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="danger-btn small-btn"
                              disabled={uploadingBulk}
                              onClick={() => removeBulkRow(row.id)}
                            >
                              &times;
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={uploadingBulk || extractingBulk}
                    onClick={handleBulkUploadAll}
                  >
                    {uploadingBulk ? "Uploading Batch..." : `Upload All (${bulkItems.length} PDFs)`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "subjects" && (
          <div>
            <form onSubmit={handleCreateSubject} className="stacked-form">
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="adminSubBranch">Branch</label>
                  <select
                    id="adminSubBranch"
                    value={subBranch}
                    onChange={(e) => setSubBranch(e.target.value)}
                  >
                    {branches.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="adminSubSem">Semester</label>
                  <select
                    id="adminSubSem"
                    value={subSemester}
                    onChange={(e) => setSubSemester(e.target.value)}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                      <option key={sem} value={sem}>
                        Sem {sem}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="adminSubCode">Code (Optional)</label>
                  <input
                    id="adminSubCode"
                    type="text"
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value)}
                    placeholder="CS301"
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="adminSubName">New Subject Name</label>
                  <input
                    id="adminSubName"
                    type="text"
                    required
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="Operating Systems"
                  />
                </div>
                <div className="form-field align-end">
                  <button type="submit" className="primary-btn" disabled={busy}>
                    Add Subject
                  </button>
                </div>
              </div>
            </form>

            <div className="managed-list">
              <h3>
                Subjects for {subSemester === "1" || subSemester === "2" ? "Common" : subBranch}{" "}
                Semester {subSemester}
              </h3>
              {managedSubjects.length === 0 ? (
                <p className="modal-subtitle">No subjects found for this selection.</p>
              ) : (
                <ul>
                  {managedSubjects.map((sub) => (
                    <li key={sub._id || sub.name} className="managed-item">
                      <span>
                        {sub.name} {sub.code ? `(${sub.code})` : ""}
                      </span>
                      <span className="admin-actions-cell">
                        <button
                          type="button"
                          className="secondary-btn small-btn"
                          disabled={!sub._id || busy}
                          onClick={() => handleRenameSubject(sub)}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="danger-btn small-btn"
                          disabled={!sub._id || busy}
                          onClick={() => handleDeleteSubject(sub)}
                        >
                          Delete
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
