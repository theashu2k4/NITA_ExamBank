const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";
const ML_BASE = import.meta.env.VITE_ML_BASE_URL || "/ml";

async function request(path, { method = "GET", body, token, baseUrl = API_BASE } = {}) {
  const headers = {};
  const isFormData = body instanceof FormData;

  if (!isFormData && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.detail || data.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return data;
}

// Public Navigation & Resources
export function fetchBranches() {
  return request("/branches");
}

export function fetchCategories() {
  return request("/categories");
}

export function fetchV2Subjects(branch, semester) {
  const params = new URLSearchParams({ branch, semester: String(semester) });
  return request(`/v2/subjects?${params.toString()}`);
}

export function fetchAllV2Subjects() {
  return request("/v2/subjects/all");
}

export function fetchResources({
  branch,
  semester,
  subject,
  category,
  year,
  search,
  page = 1,
  limit = 10,
}) {
  const params = new URLSearchParams();
  if (branch) params.set("branch", branch);
  if (semester) params.set("semester", String(semester));
  if (subject) params.set("subject", subject);
  if (category) params.set("category", category);
  if (year) params.set("year", String(year));
  if (search) params.set("search", search);
  params.set("page", String(page));
  params.set("limit", String(limit));

  return request(`/resources?${params.toString()}`);
}

// Authentication
export function registerUser(payload) {
  return request("/auth/register", { method: "POST", body: payload });
}

export function loginUser(payload) {
  return request("/auth/login", { method: "POST", body: payload });
}

export function fetchCurrentUser(token) {
  return request("/auth/me", { token });
}

// Admin: Subjects
export function createSubject(payload, token) {
  return request("/subjects", { method: "POST", body: payload, token });
}

export function updateSubject(id, payload, token) {
  return request(`/subjects/${id}`, { method: "PATCH", body: payload, token });
}

export function deleteSubject(id, { force = false } = {}, token) {
  const suffix = force ? "?force=true" : "";
  return request(`/subjects/${id}${suffix}`, { method: "DELETE", token });
}

// Admin: Resources (accepts FormData for PDF uploads or plain JSON for Drive URLs)
export function createResource(payload, token) {
  return request("/resources", { method: "POST", body: payload, token });
}

export function updateResource(id, payload, token) {
  return request(`/resources/${id}`, { method: "PATCH", body: payload, token });
}

export function deleteResource(id, token) {
  return request(`/resources/${id}`, { method: "DELETE", token });
}

// Phase 2 ML Service (Python + FastAPI)
export function searchSemanticQuestions({ q, topK = 5, subject }) {
  const params = new URLSearchParams({ q, top_k: String(topK) });
  if (subject) params.set("subject", subject);
  return request(`/search?${params.toString()}`, { baseUrl: ML_BASE });
}

export function fetchTopicFrequency(subject) {
  const suffix = subject ? `?subject=${encodeURIComponent(subject)}` : "";
  return request(`/topic-frequency${suffix}`, { baseUrl: ML_BASE });
}

export function fetchMlMetrics() {
  return request("/metrics", { baseUrl: ML_BASE });
}

export function extractPdfQuestions(file) {
  const formData = new FormData();
  formData.append("file", file);
  return request("/extract-questions", {
    method: "POST",
    body: formData,
    baseUrl: ML_BASE,
  });
}

export function analyzePyqQuestions({ questions, subject, year = 2025 }) {
  return request("/analyze-topics", {
    method: "POST",
    body: { questions, subject, year },
    baseUrl: ML_BASE,
  });
}

export function extractPdfMetadata(file, knownSubjects = []) {
  const formData = new FormData();
  formData.append("file", file);
  if (knownSubjects.length > 0) {
    formData.append(
      "known_subjects_json",
      JSON.stringify(
        knownSubjects.map((s) => ({
          branch: s.branch,
          semester: s.semester,
          name: s.name,
        }))
      )
    );
  }
  return request("/extract-metadata", {
    method: "POST",
    body: formData,
    baseUrl: ML_BASE,
  });
}
