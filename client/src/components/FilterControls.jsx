const SEMESTERS = [
  { value: "1", label: "1st Semester" },
  { value: "2", label: "2nd Semester" },
  { value: "3", label: "3rd Semester" },
  { value: "4", label: "4th Semester" },
  { value: "5", label: "5th Semester" },
  { value: "6", label: "6th Semester" },
  { value: "7", label: "7th Semester" },
  { value: "8", label: "8th Semester" },
];

export default function FilterControls({
  branches,
  selectedBranch,
  selectedSemester,
  selectedSubject,
  subjects,
  loadingBranches,
  loadingSubjects,
  onBranchChange,
  onSemesterChange,
  onSubjectChange,
}) {
  const subjectDisabled =
    !selectedBranch || !selectedSemester || loadingSubjects || subjects.length === 0;
  const isFirstYear = selectedSemester === "1" || selectedSemester === "2";

  return (
    <div className="filter-card">
      <div className="controls">
        <div className="control-group">
          <label htmlFor="branchSelect" className="step-label">
            <span className="step-num">1</span> Branch
          </label>
          <select
            id="branchSelect"
            value={selectedBranch}
            disabled={loadingBranches}
            onChange={(e) => onBranchChange(e.target.value)}
          >
            <option value="">
              {loadingBranches ? "Loading branches..." : "Select your branch"}
            </option>
            {branches.map((branch) => (
              <option key={branch.code} value={branch.code}>
                {branch.name}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <label htmlFor="semesterSelect" className="step-label">
            <span className="step-num">2</span> Semester
          </label>
          <select
            id="semesterSelect"
            value={selectedSemester}
            disabled={!selectedBranch}
            onChange={(e) => onSemesterChange(e.target.value)}
          >
            <option value="">Select semester</option>
            {SEMESTERS.map((sem) => (
              <option key={sem.value} value={sem.value}>
                {sem.label}
              </option>
            ))}
          </select>
        </div>

        <div className="control-group">
          <label htmlFor="subjectSelect" className="step-label">
            <span className="step-num">3</span> Subject
          </label>
          <select
            id="subjectSelect"
            value={selectedSubject}
            disabled={subjectDisabled}
            onChange={(e) => onSubjectChange(e.target.value)}
          >
            <option value="">
              {loadingSubjects
                ? "Loading subjects..."
                : selectedBranch && selectedSemester && subjects.length === 0
                  ? "No subjects added yet"
                  : "Select subject"}
            </option>
            {subjects.map((subjectName) => (
              <option key={subjectName} value={subjectName}>
                {subjectName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedBranch && isFirstYear && (
        <div className="common-pill">
          <span>
            First-year <strong>Common</strong> syllabus applied (shared across all branches).
          </span>
        </div>
      )}
    </div>
  );
}
