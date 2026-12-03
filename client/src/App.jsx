import { useEffect, useState } from "react";
import Header from "./components/Header";
import FilterControls from "./components/FilterControls";
import PaperTable from "./components/PaperTable";
import {
  fetchBranches,
  fetchSubjects,
  fetchPapers,
} from "./api/examBankApi";

export default function App() {
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [selectedSemester, setSelectedSemester] = useState("");
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [papers, setPapers] = useState([]);

  const [loadingBranches, setLoadingBranches] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingPapers, setLoadingPapers] = useState(false);
  const [error, setError] = useState("");

  // 1. Load branch list once on mount.
  useEffect(() => {
    let ignore = false;

    async function loadBranches() {
      try {
        setError("");
        const data = await fetchBranches();
        if (!ignore) {
          setBranches(data.branches || []);
        }
      } catch (err) {
        if (!ignore) {
          setError(
            `Could not load branches from the server (${err.message}). Make sure the Express server is running on port 5000.`
          );
        }
      } finally {
        if (!ignore) {
          setLoadingBranches(false);
        }
      }
    }

    loadBranches();
    return () => {
      ignore = true;
    };
  }, []);

  // 2. Load subjects whenever branch + semester are both selected.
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
        const data = await fetchSubjects(selectedBranch, selectedSemester);
        if (!ignore) {
          setSubjects(data.subjects || []);
        }
      } catch (err) {
        if (!ignore) {
          setSubjects([]);
          setError(`Failed to load subjects: ${err.message}`);
        }
      } finally {
        if (!ignore) {
          setLoadingSubjects(false);
        }
      }
    }

    loadSubjects();
    return () => {
      ignore = true;
    };
  }, [selectedBranch, selectedSemester]);

  // 3. Load year-wise papers whenever a subject is selected.
  useEffect(() => {
    if (!selectedBranch || !selectedSemester || !selectedSubject) {
      setPapers([]);
      return;
    }

    let ignore = false;

    async function loadPapers() {
      setLoadingPapers(true);
      setError("");
      try {
        const data = await fetchPapers({
          branch: selectedBranch,
          semester: selectedSemester,
          subject: selectedSubject,
        });
        if (!ignore) {
          setPapers(data.papers || []);
        }
      } catch (err) {
        if (!ignore) {
          setPapers([]);
          setError(`Failed to load question papers: ${err.message}`);
        }
      } finally {
        if (!ignore) {
          setLoadingPapers(false);
        }
      }
    }

    loadPapers();
    return () => {
      ignore = true;
    };
  }, [selectedBranch, selectedSemester, selectedSubject]);

  function handleBranchChange(branchCode) {
    setSelectedBranch(branchCode);
    setSelectedSemester("");
    setSelectedSubject("");
    setSubjects([]);
    setPapers([]);
  }

  function handleSemesterChange(semester) {
    setSelectedSemester(semester);
    setSelectedSubject("");
    setPapers([]);
  }

  const isFirstYear = selectedSemester === "1" || selectedSemester === "2";

  return (
    <div className="container">
      <Header />

      {error && <div className="error-banner">{error}</div>}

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
        onSubjectChange={setSelectedSubject}
      />

      {selectedBranch && isFirstYear && (
        <p className="common-note">
          Showing <strong>Common</strong> first-year subjects (shared across all
          branches).
        </p>
      )}

      <PaperTable
        selectedBranch={selectedBranch}
        selectedSemester={selectedSemester}
        selectedSubject={selectedSubject}
        subjectsCount={subjects.length}
        loadingSubjects={loadingSubjects}
        loadingPapers={loadingPapers}
        papers={papers}
      />
    </div>
  );
}
