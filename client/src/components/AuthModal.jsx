import { useState } from "react";
import { loginUser, registerUser } from "../api/examBankApi";

export default function AuthModal({ branches, onClose, onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [branch, setBranch] = useState("");
  const [semester, setSemester] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const result =
        mode === "login"
          ? await loginUser({ email, password })
          : await registerUser({
              name,
              email,
              password,
              branch: branch || undefined,
              semester: semester ? Number(semester) : undefined,
            });

      onAuthSuccess(result.token, result.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="modal-header">
          <h2>{mode === "login" ? "Sign In" : "Student Sign Up"}</h2>
          <button
            type="button"
            className="close-btn"
            onClick={onClose}
            aria-label="Close authentication modal"
          >
            &times;
          </button>
        </div>

        <div className="auth-switch">
          <button
            type="button"
            className={`category-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Login
          </button>
          <button
            type="button"
            className={`category-tab ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Student Sign Up
          </button>
        </div>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit} className="stacked-form">
          {mode === "register" && (
            <div className="form-field">
              <label htmlFor="authName">Full Name</label>
              <input
                id="authName"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ashutosh Chaubey"
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="authEmail">Email</label>
            <input
              id="authEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@nita.ac.in"
            />
          </div>

          <div className="form-field">
            <label htmlFor="authPassword">Password</label>
            <input
              id="authPassword"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
            />
          </div>

          {mode === "register" && (
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="authBranch">Branch (Optional)</label>
                <select
                  id="authBranch"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                >
                  <option value="">Select Branch</option>
                  {branches.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="authSemester">Semester (Optional)</label>
                <select
                  id="authSemester"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                >
                  <option value="">Select</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <button type="submit" className="primary-btn" disabled={submitting}>
            {submitting
              ? "Please wait..."
              : mode === "login"
                ? "Sign In"
                : "Create Student Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
