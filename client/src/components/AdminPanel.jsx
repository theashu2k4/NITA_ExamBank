import { useEffect, useState } from "react";
import {
  createResource,
  createSubject,
  deleteSubject,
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
  const [activeTab, setActiveTab] = useState("resources");

  // Resource form state
  const [resBranch, setResBranch] = useState("CSE");
  const [resSemester, setResSemester] = useState("1");
  const [resSubjects, setResSubjects] = useState([]);
  const [resSubject, setResSubject] = useState("");
  const [resCategory, setResCategory] = useState("PYQ");
  const [resTitle, setResTitle] = useState("");
  const [resExamType, setResExamType] = useState("N/A");
  const [resYear, setResYear] = useState("");
  const [storageMode, setStorageMode] = useState("drive");
  const [resUrl, setResUrl] = useState("");
  const [resFile, setResFile] = useState(null);

  // Subject management state
  const [subBranch, setSubBranch] = useState("CSE");
  const [subSemester, setSubSemester] = useState("1");
  const [subName, setSubName] = useState("");
  const [subCode, setSubCode] = useState("");
  const [managedSubjects, setManagedSubjects] = useState([]);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  // Populate form when Admin clicks Edit on a row in ResourceTable
  useEffect(() => {
    if (!editingResource) return;
    setActiveTab("resources");
    setResBranch(editingResource.branch === "Common" ? "CSE" : editingResource.branch);
    setResSemester(String(editingResource.semester));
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

  // Load subjects for Resource form dropdown
  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const data = await fetchV2Subjects(resBranch, resSemester);
        if (!ignore) {
          setResSubjects(data.subjects || []);
          if (!editingResource && data.subjects?.length) {
            setResSubject((prev) =>
              data.subjects.includes(prev) ? prev : data.subjects[0]
            );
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

  // Load subjects for Manage Subjects tab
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

  async function handleResourceSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ type: "", text: "" });

    try {
      if (storageMode === "upload") {
        const formData = new FormData();
        if (!editingResource) {
          formData.append("branch", resBranch);
          formData.append("semester", resSemester);
          formData.append("subject", resSubject);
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
                subject: resSubject,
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
      onDataChanged();
    } catch (err) {
      setFeedback({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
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
      await loadManagedSubjects(subBranch, subSemester);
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
      await loadManagedSubjects(subBranch, subSemester);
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
      await loadManagedSubjects(subBranch, subSemester);
      onDataChanged();
    } catch (err) {
      if (err.status === 400 && window.confirm(`${err.message}\n\nForce delete anyway?`)) {
        try {
          await deleteSubject(sub._id, { force: true }, token);
          setFeedback({
            type: "success",
            text: `Deleted "${sub.name}" and its attached resources.`,
          });
          await loadManagedSubjects(subBranch, subSemester);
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
    <section className="admin-panel">
      <div className="admin-header">
        <h2>Admin Management</h2>
        <div className="auth-switch">
          <button
            type="button"
            className={`category-tab ${activeTab === "resources" ? "active" : ""}`}
            onClick={() => setActiveTab("resources")}
          >
            {editingResource ? "Edit Resource" : "Add Resource"}
          </button>
          <button
            type="button"
            className={`category-tab ${activeTab === "subjects" ? "active" : ""}`}
            onClick={() => setActiveTab("subjects")}
          >
            Manage Subjects
          </button>
        </div>
      </div>

      {feedback.text && (
        <div
          className={
            feedback.type === "error" ? "error-banner" : "success-banner"
          }
        >
          {feedback.text}
        </div>
      )}

      {activeTab === "resources" ? (
        <form onSubmit={handleResourceSubmit} className="stacked-form">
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
                    {sem}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="adminResSubject">Subject</label>
              <select
                id="adminResSubject"
                value={resSubject}
                required
                disabled={Boolean(editingResource)}
                onChange={(e) => setResSubject(e.target.value)}
              >
                {resSubjects.length === 0 ? (
                  <option value="">No subjects yet</option>
                ) : (
                  resSubjects.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))
                )}
              </select>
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
              placeholder="e.g., Unit 2 Handwritten Notes"
            />
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>Source Type</label>
              <div className="auth-switch">
                <button
                  type="button"
                  className={`category-tab ${storageMode === "drive" ? "active" : ""}`}
                  onClick={() => setStorageMode("drive")}
                >
                  Google Drive / URL
                </button>
                <button
                  type="button"
                  className={`category-tab ${storageMode === "upload" ? "active" : ""}`}
                  onClick={() => setStorageMode("upload")}
                >
                  Upload PDF File
                </button>
              </div>
            </div>
            <div className="form-field">
              {storageMode === "drive" ? (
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
              ) : (
                <>
                  <label htmlFor="adminResFile">PDF File (max 10 MB)</label>
                  <input
                    id="adminResFile"
                    type="file"
                    accept="application/pdf,.pdf"
                    required={!editingResource}
                    onChange={(e) => setResFile(e.target.files?.[0] || null)}
                  />
                </>
              )}
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="primary-btn" disabled={busy}>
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
      ) : (
        <div className="subjects-admin">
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
                      {sem}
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
              Existing Subjects ({subSemester === "1" || subSemester === "2" ? "Common" : subBranch}{" "}
              Sem {subSemester})
            </h3>
            {managedSubjects.length === 0 ? (
              <p className="status-message">No subjects found for this selection.</p>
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
    </section>
  );
}
