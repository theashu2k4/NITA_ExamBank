export default function ResourceTable({
  selectedBranch,
  selectedSemester,
  selectedSubject,
  selectedCategory,
  subjectsCount,
  loadingSubjects,
  loadingResources,
  resources,
  pagination,
  searchQuery,
  onSearchChange,
  onPageChange,
  isAdmin,
  onEditResource,
  onDeleteResource,
}) {
  if (!selectedBranch || !selectedSemester) {
    return (
      <div id="tableContainer">
        <p className="status-message">
          Choose a branch and semester above to browse available subjects.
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
          Select a subject from the dropdown to explore {selectedCategory} resources.
        </p>
      </div>
    );
  }

  return (
    <div className="resources-wrapper">
      <div className="search-row">
        <input
          type="text"
          className="search-input"
          placeholder={`Filter ${selectedCategory} by title...`}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {pagination && (
          <span className="result-count">
            {pagination.total} resource{pagination.total === 1 ? "" : "s"} found
          </span>
        )}
      </div>

      <div id="tableContainer">
        {loadingResources ? (
          <p className="status-message">Loading {selectedCategory} resources...</p>
        ) : resources.length === 0 ? (
          <p className="status-message">
            No {selectedCategory} resources available for {selectedSubject} yet.
          </p>
        ) : (
          <table className="notes-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Details</th>
                <th>Source</th>
                <th>Download</th>
                {isAdmin && <th>Manage</th>}
              </tr>
            </thead>
            <tbody>
              {resources.map((item, idx) => {
                const details = [
                  item.examType && item.examType !== "N/A" ? item.examType : null,
                  item.year || null,
                ]
                  .filter(Boolean)
                  .join(" • ");

                return (
                  <tr
                    key={
                      item._id ||
                      `${item.branch}-${item.semester}-${item.subject}-${item.title}-${idx}`
                    }
                  >
                    <td className="title-cell">{item.title}</td>
                    <td>{details || item.category}</td>
                    <td>
                      <span className="source-badge">
                        {item.storageType === "upload" ? "PDF Upload" : "Google Drive"}
                      </span>
                    </td>
                    <td>
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="download-btn"
                        >
                          Download
                        </a>
                      ) : (
                        <span className="not-available">Not Available</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="admin-actions-cell">
                        <button
                          type="button"
                          className="secondary-btn small-btn"
                          disabled={!item._id}
                          onClick={() => onEditResource(item)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="danger-btn small-btn"
                          disabled={!item._id}
                          onClick={() => onDeleteResource(item)}
                        >
                          Delete
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="secondary-btn"
            disabled={!pagination.hasPrevPage}
            onClick={() => onPageChange(pagination.page - 1)}
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="secondary-btn"
            disabled={!pagination.hasNextPage}
            onClick={() => onPageChange(pagination.page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
