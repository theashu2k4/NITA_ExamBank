const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";

async function requestJson(path) {
  const response = await fetch(`${API_BASE}${path}`);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }

  return data;
}

export function fetchBranches() {
  return requestJson("/branches");
}

export function fetchSubjects(branch, semester) {
  const params = new URLSearchParams({ branch, semester: String(semester) });
  return requestJson(`/subjects?${params.toString()}`);
}

export function fetchPapers({ branch, semester, subject }) {
  const params = new URLSearchParams({
    branch,
    semester: String(semester),
    subject,
  });
  return requestJson(`/papers?${params.toString()}`);
}
