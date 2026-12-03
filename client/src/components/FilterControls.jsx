const SEMESTERS = [
  { value: "1", label: "1st" },
  { value: "2", label: "2nd" },
  { value: "3", label: "3rd" },
  { value: "4", label: "4th" },
  { value: "5", label: "5th" },
  { value: "6", label: "6th" },
  { value: "7", label: "7th" },
  { value: "8", label: "8th" },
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

  return (
    <div className="controls">
      <div className="control-group">
        <label htmlFor="branchSelect">Branch:</label>
        <select
          id="branchSelect"
          value={selectedBranch}
          disabled={loadingBranches}
          onChange={(e) => onBranchChange(e.target.value)}
        >
          <option value="">
            {loadingBranches ? "Loading branches..." : "Select Your Branch"}
          </option>
          {branches.map((branch) => (
            <option key={branch.code} value={branch.code}>
              {branch.name}
            </option>
          ))}
        </select>
      </div>

      <div className="control-group">
        <label htmlFor="semesterSelect">Semester:</label>
        <select
          id="semesterSelect"
          value={selectedSemester}
          disabled={!selectedBranch}
          onChange={(e) => onSemesterChange(e.target.value)}
        >
          <option value="">Select Your Semester</option>
          {SEMESTERS.map((sem) => (
            <option key={sem.value} value={sem.value}>
              {sem.label}
            </option>
          ))}
        </select>
      </div>

      <div className="control-group">
        <label htmlFor="subjectSelect">Subject:</label>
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
                ? "No subjects available"
                : "-- Select Subject --"}
          </option>
          {subjects.map((subjectName) => (
            <option key={subjectName} value={subjectName}>
              {subjectName}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
