const CATEGORY_LABELS = {
  PYQ: "Previous Year Papers",
  Notes: "Notes",
  Assignment: "Assignments",
  "Class Test": "Class Tests",
  "Lab Manual": "Lab Manuals",
};

export default function CategoryTabs({
  categories,
  selectedCategory,
  onSelectCategory,
}) {
  return (
    <div className="category-section">
      <div className="category-tabs" role="tablist" aria-label="Resource categories">
        {categories.map((category) => {
          const isActive = category === selectedCategory;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`category-tab ${isActive ? "active" : ""}`}
              onClick={() => onSelectCategory(category)}
            >
              {CATEGORY_LABELS[category] || category}
            </button>
          );
        })}
      </div>
    </div>
  );
}
