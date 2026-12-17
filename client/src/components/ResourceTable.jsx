function DocumentIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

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
  onSelectCategory,
  onPageChange,
  isAdmin,
  onEditResource,
  onDeleteResource,
}) {
  if (!selectedBranch || !selectedSemester) {
    return (
      <div className="empty-state">
        <h3>Start by picking your branch and semester</h3>
        <p>
          Choose a branch and semester above to see all subjects and available
          question papers, notes, and lab manuals.
        </p>
      </div>
    );
  }

  if (loadingSubjects) {
    return (
      <div className="empty-state">
        <h3>Loading subjects...</h3>
        <p>Fetching curriculum for Semester {selectedSemester}.</p>
      </div>
    );
  }

  if (subjectsCount === 0) {
    return (
      <div className="empty-state">
        <h3>No subjects added yet</h3>
        <p>
          No subjects are listed for {selectedBranch} Semester {selectedSemester}{" "}
          yet.
        </p>
      </div>
    );
  }

  if (!selectedSubject) {
    return (
      <div className="empty-state">
        <h3>Pick a subject to view resources</h3>
        <p>
          Choose any of the {subjectsCount} subjects in the dropdown above to
          browse {selectedCategory} files and links.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="results-toolbar">
        <div className="search-input-wrap">
          <SearchIcon />
          <input
            type="text"
            placeholder={`Search within ${selectedSubject}...`}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        {pagination && (
          <span className="result-count">
            {pagination.total} {pagination.total === 1 ? "item" : "items"} available
          </span>
        )}
      </div>

      {loadingResources ? (
        <div className="empty-state">
          <h3>Loading {selectedCategory} resources...</h3>
          <p>Fetching files for {selectedSubject}.</p>
        </div>
      ) : resources.length === 0 ? (
        <div className="empty-state">
          <h3>No {selectedCategory} resources yet</h3>
          <p>
            Nothing has been uploaded under {selectedCategory} for{" "}
            <strong>{selectedSubject}</strong> yet.
          </p>
          {selectedCategory !== "PYQ" && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onSelectCategory("PYQ")}
            >
              Check Previous Year Papers
            </button>
          )}
        </div>
      ) : (
        <div className="resource-list">
          {resources.map((item, idx) => (
            <div
              className="resource-card"
              key={
                item._id ||
                `${item.branch}-${item.semester}-${item.subject}-${item.title}-${idx}`
              }
            >
              <div className="resource-info">
                <div className="resource-icon">
                  <DocumentIcon />
                </div>
                <div>
                  <div className="resource-title">{item.title}</div>
                  <div className="resource-meta">
                    {item.examType && item.examType !== "N/A" && (
                      <span className="meta-pill">{item.examType}</span>
                    )}
                    {item.year && <span className="meta-pill year">{item.year}</span>}
                    <span className="meta-pill">
                      {item.storageType === "upload" ? "PDF Document" : "Google Drive"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="resource-actions">
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="download-btn"
                  >
                    <DownloadIcon />
                    Open / Download
                  </a>
                ) : (
                  <span className="meta-pill">Unavailable</span>
                )}

                {isAdmin && (
                  <>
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
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="secondary-btn small-btn"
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
            className="secondary-btn small-btn"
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
