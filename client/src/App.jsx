import { useCallback, useEffect, useState } from "react";
import Header from "./components/Header";
import FilterControls from "./components/FilterControls";
import CategoryTabs from "./components/CategoryTabs";
import ResourceTable from "./components/ResourceTable";
import AuthModal from "./components/AuthModal";
import AdminPanel from "./components/AdminPanel";
import MlInsightsPanel from "./components/MlInsightsPanel";
import {
  deleteResource,
  fetchBranches,
  fetchCategories,
  fetchCurrentUser,
  fetchResources,
  fetchV2Subjects,
} from "./api/examBankApi";

const DEFAULT_CATEGORIES = [
  "PYQ",
  "Notes",
  "Assignment",
  "Class Test",
  "Lab Manual",
];
const TOKEN_STORAGE_KEY = "nita_exambank_token";

export default function App() {
  const [branches, setBranches] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [selectedSemester, setSelectedSemester] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("PYQ");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);

  const [resources, setResources] = useState([]);
  const [pagination, setPagination] = useState(null);

  const [loadingBranches, setLoadingBranches] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingResources, setLoadingResources] = useState(false);
  const [error, setError] = useState("");

  // Auth & Admin state
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY) || "");
  const [user, setUser] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [showMlPanel, setShowMlPanel] = useState(false);
  const [editingResource, setEditingResource] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // 1. Restore signed-in session if a token is stored.
  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }

    let ignore = false;
    fetchCurrentUser(token)
      .then((data) => {
        if (!ignore) setUser(data.user);
      })
      .catch(() => {
        if (!ignore) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          setToken("");
          setUser(null);
        }
      });

    return () => {
      ignore = true;
    };
  }, [token]);

  // 2. Load branches & categories once on mount.
  useEffect(() => {
    let ignore = false;

    async function loadInitialMetadata() {
      try {
        setError("");
        const [branchData, categoryData] = await Promise.all([
          fetchBranches(),
          fetchCategories(),
        ]);
        if (!ignore) {
          setBranches(branchData.branches || []);
          if (categoryData.categories?.length) {
            setCategories(categoryData.categories);
          }
        }
      } catch (err) {
        if (!ignore) {
          setError(
            `Could not reach the backend server (${err.message}). Make sure Express is running on port 5000.`
          );
        }
      } finally {
        if (!ignore) setLoadingBranches(false);
      }
    }

    loadInitialMetadata();
    return () => {
      ignore = true;
    };
  }, []);

  // 3. Load subjects whenever Branch + Semester change.
  useEffect(() => {
    if (!selectedBranch || !selectedSemester) {
      setSubjects([]);
      return;
    }

    let ignore = false;
    async function loadSubjects() {
      setLoadingSubjects(true);
      setError("");
      try {
        const data = await fetchV2Subjects(selectedBranch, selectedSemester);
        if (!ignore) {
          setSubjects(data.subjects || []);
        }
      } catch (err) {
        if (!ignore) {
          setSubjects([]);
          setError(`Failed to load subjects: ${err.message}`);
        }
      } finally {
        if (!ignore) setLoadingSubjects(false);
      }
    }

    loadSubjects();
    return () => {
      ignore = true;
    };
  }, [selectedBranch, selectedSemester, refreshTick]);

  // 4. Load paginated resources whenever Subject, Category, Search, or Page changes.
  useEffect(() => {
    if (!selectedBranch || !selectedSemester || !selectedSubject) {
      setResources([]);
      setPagination(null);
      return;
    }

    let ignore = false;
    async function loadResources() {
      setLoadingResources(true);
      setError("");
      try {
        const data = await fetchResources({
          branch: selectedBranch,
          semester: selectedSemester,
          subject: selectedSubject,
          category: selectedCategory,
          search: searchQuery.trim() || undefined,
          page,
          limit: 10,
        });
        if (!ignore) {
          setResources(data.resources || []);
          setPagination(data.pagination || null);
        }
      } catch (err) {
        if (!ignore) {
          setResources([]);
          setPagination(null);
          setError(`Failed to load resources: ${err.message}`);
        }
      } finally {
        if (!ignore) setLoadingResources(false);
      }
    }

    loadResources();
    return () => {
      ignore = true;
    };
  }, [
    selectedBranch,
    selectedSemester,
    selectedSubject,
    selectedCategory,
    searchQuery,
    page,
    refreshTick,
  ]);

  function handleBranchChange(branchCode) {
    setSelectedBranch(branchCode);
    setSelectedSemester("");
    setSelectedSubject("");
    setSearchQuery("");
    setPage(1);
    setSubjects([]);
    setResources([]);
    setPagination(null);
  }

  function handleSemesterChange(semester) {
    setSelectedSemester(semester);
    setSelectedSubject("");
    setSearchQuery("");
    setPage(1);
    setResources([]);
    setPagination(null);
  }

  function handleSubjectChange(subjectName) {
    setSelectedSubject(subjectName);
    setSearchQuery("");
    setPage(1);
  }

  function handleCategoryChange(category) {
    setSelectedCategory(category);
    setPage(1);
  }

  function handleSearchChange(value) {
    setSearchQuery(value);
    setPage(1);
  }

  function handleAuthSuccess(newToken, signedInUser) {
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(signedInUser);
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken("");
    setUser(null);
    setShowAdminPanel(false);
    setEditingResource(null);
  }

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  async function handleDeleteResource(resource) {
    if (!resource._id) return;
    if (!window.confirm(`Delete "${resource.title}"?`)) return;

    try {
      await deleteResource(resource._id, token);
      triggerRefresh();
    } catch (err) {
      setError(`Delete failed: ${err.message}`);
    }
  }

  function handleEditResource(resource) {
    setEditingResource(resource);
    setShowAdminPanel(true);
  }

  const isFirstYear = selectedSemester === "1" || selectedSemester === "2";
  const isAdmin = user?.role === "admin";

  return (
    <div className="container">
      <div className="top-bar">
        <span className="version-badge">NITA ExamBank V2</span>
        <div className="auth-controls">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => setShowMlPanel((prev) => !prev)}
          >
            {showMlPanel ? "Hide PYQ AI Insights" : "PYQ AI Insights"}
          </button>
          {user ? (
            <>
              <span className="user-pill">
                {user.name} ({user.role})
              </span>
              {isAdmin && (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowAdminPanel((prev) => !prev)}
                >
                  {showAdminPanel ? "Hide Admin" : "Admin Panel"}
                </button>
              )}
              <button
                type="button"
                className="secondary-btn"
                onClick={handleLogout}
              >
                Logout
              </button>
            </>
          ) : (
            <button
              type="button"
              className="primary-btn"
              onClick={() => setShowAuthModal(true)}
            >
              Sign In / Sign Up
            </button>
          )}
        </div>
      </div>

      <Header />

      {error && <div className="error-banner">{error}</div>}

      {isAdmin && showAdminPanel && (
        <AdminPanel
          token={token}
          branches={branches}
          categories={categories}
          editingResource={editingResource}
          onClearEdit={() => setEditingResource(null)}
          onDataChanged={triggerRefresh}
        />
      )}

      {showMlPanel && <MlInsightsPanel selectedSubject={selectedSubject} />}

      <FilterControls
        branches={branches}
        selectedBranch={selectedBranch}
        selectedSemester={selectedSemester}
        selectedSubject={selectedSubject}
        subjects={subjects}
        loadingBranches={loadingBranches}
        loadingSubjects={loadingSubjects}
        onBranchChange={handleBranchChange}
        onSemesterChange={handleSemesterChange}
        onSubjectChange={handleSubjectChange}
      />

      {selectedBranch && isFirstYear && (
        <p className="common-note">
          Showing <strong>Common</strong> first-year subjects (shared across all
          branches).
        </p>
      )}

      {selectedSubject && (
        <CategoryTabs
          categories={categories}
          selectedCategory={selectedCategory}
          onSelectCategory={handleCategoryChange}
        />
      )}

      <ResourceTable
        selectedBranch={selectedBranch}
        selectedSemester={selectedSemester}
        selectedSubject={selectedSubject}
        selectedCategory={selectedCategory}
        subjectsCount={subjects.length}
        loadingSubjects={loadingSubjects}
        loadingResources={loadingResources}
        resources={resources}
        pagination={pagination}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onPageChange={setPage}
        isAdmin={isAdmin}
        onEditResource={handleEditResource}
        onDeleteResource={handleDeleteResource}
      />

      {showAuthModal && (
        <AuthModal
          branches={branches}
          onClose={() => setShowAuthModal(false)}
          onAuthSuccess={handleAuthSuccess}
        />
      )}
    </div>
  );
}
