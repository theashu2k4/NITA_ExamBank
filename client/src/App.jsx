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

function BrandLogo() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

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

  // Navigation & Auth state
  const [activeView, setActiveView] = useState("browse"); // 'browse' | 'ml' | 'admin'
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY) || "");
  const [user, setUser] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [editingResource, setEditingResource] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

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
    setEditingResource(null);
    if (activeView === "admin") {
      setActiveView("browse");
    }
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
    setActiveView("admin");
  }

  const isAdmin = user?.role === "admin";
  const userInitial = user?.name ? user.name.trim()[0].toUpperCase() : "U";

  return (
    <div className="app-shell">
      <nav className="navbar">
        <div className="brand">
          <div className="brand-mark">
            <BrandLogo />
          </div>
          <div>
            <div className="brand-name">NITA ExamBank</div>
            <div className="brand-sub">Academic Archive</div>
          </div>
        </div>

        <div className="nav-tabs" role="navigation" aria-label="Primary views">
          <button
            type="button"
            className={`nav-tab ${activeView === "browse" ? "active" : ""}`}
            onClick={() => setActiveView("browse")}
          >
            Browse Resources
          </button>
          <button
            type="button"
            className={`nav-tab ${activeView === "ml" ? "active" : ""}`}
            onClick={() => setActiveView("ml")}
          >
            AI PYQ Search
          </button>
          {isAdmin && (
            <button
              type="button"
              className={`nav-tab ${activeView === "admin" ? "active" : ""}`}
              onClick={() => setActiveView("admin")}
            >
              Admin Panel
            </button>
          )}
        </div>

        <div className="auth-controls">
          {user ? (
            <>
              <div className="user-chip">
                <span className="user-avatar">{userInitial}</span>
                <span className="user-name">{user.name}</span>
                <span className={`role-badge ${isAdmin ? "admin" : ""}`}>
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                className="secondary-btn small-btn"
                onClick={handleLogout}
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              className="primary-btn"
              onClick={() => setShowAuthModal(true)}
            >
              Sign In
            </button>
          )}
        </div>
      </nav>

      <main className="main-content">
        {error && <div className="error-banner">{error}</div>}

        {activeView === "browse" && (
          <>
            <Header />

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
              onSelectCategory={handleCategoryChange}
              onPageChange={setPage}
              isAdmin={isAdmin}
              onEditResource={handleEditResource}
              onDeleteResource={handleDeleteResource}
            />
          </>
        )}

        {activeView === "ml" && (
          <MlInsightsPanel selectedSubject={selectedSubject} />
        )}

        {activeView === "admin" && isAdmin && (
          <AdminPanel
            token={token}
            branches={branches}
            categories={categories}
            editingResource={editingResource}
            onClearEdit={() => setEditingResource(null)}
            onDataChanged={triggerRefresh}
          />
        )}
      </main>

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
