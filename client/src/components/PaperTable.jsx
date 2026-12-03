function PaperLink({ url, label }) {
  if (!url || url === "#") {
    return <span className="not-available">Not Available</span>;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="download-btn"
    >
      {label}
    </a>
  );
}

export default function PaperTable({
  selectedBranch,
  selectedSemester,
  selectedSubject,
  subjectsCount,
  loadingSubjects,
  loadingPapers,
  papers,
}) {
  if (!selectedBranch || !selectedSemester) {
    return (
      <div id="tableContainer">
        <p className="status-message">
          Choose a branch and semester above to view available subjects.
        </p>
      </div>
    );
  }

  if (loadingSubjects) {
    return (
      <div id="tableContainer">
        <p className="status-message">Loading subjects...</p>
      </div>
    );
  }

  if (subjectsCount === 0) {
    return (
      <div id="tableContainer">
        <p className="status-message">
          No subjects have been added for this branch and semester yet.
        </p>
      </div>
    );
  }

  if (!selectedSubject) {
    return (
      <div id="tableContainer">
        <p className="status-message">
          Select a subject from the dropdown to see available PYQs.
        </p>
      </div>
    );
  }

  if (loadingPapers) {
    return (
      <div id="tableContainer">
        <p className="status-message">Loading question papers...</p>
      </div>
    );
  }

  if (papers.length === 0) {
    return (
      <div id="tableContainer">
        <p className="status-message">
          No question papers found for {selectedSubject}.
        </p>
      </div>
    );
  }

  return (
    <div id="tableContainer">
      <table className="notes-table">
        <thead>
          <tr>
            <th>Year</th>
            <th>Mid Term Papers</th>
            <th>End Term Papers</th>
          </tr>
        </thead>
        <tbody>
          {papers.map((paper) => (
            <tr key={`${paper.branch}-${paper.semester}-${paper.subject}-${paper.year}`}>
              <td>{paper.year}</td>
              <td>
                <PaperLink url={paper.midTermUrl} label="Download Mid Term" />
              </td>
              <td>
                <PaperLink url={paper.endTermUrl} label="Download End Term" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
