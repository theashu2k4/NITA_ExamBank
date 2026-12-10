const resourceRepository = require("../services/resourceRepository");
const {
  normalizeBranch,
  parseSemester,
  parseCategory,
  parseExamType,
  parseYear,
  parsePositiveInt,
} = require("../middleware/validate");

function listCategories(_req, res) {
  const categories = resourceRepository.getCategories();
  res.json({
    status: "ok",
    count: categories.length,
    categories,
  });
}

async function listV2Subjects(req, res, next) {
  try {
    const branch = normalizeBranch(req.query.branch);
    const semester = parseSemester(req.query.semester);

    const { lookupBranch, source, subjects, subjectDetails } =
      await resourceRepository.getSubjects({ branch, semester });

    res.json({
      status: "ok",
      branch,
      lookupBranch,
      semester,
      source,
      count: subjects.length,
      subjects,
      subjectDetails,
    });
  } catch (error) {
    next(error);
  }
}

async function listResources(req, res, next) {
  try {
    const branch = normalizeBranch(req.query.branch, { required: false });
    const semester = parseSemester(req.query.semester, { required: false });
    const subject = req.query.subject ? String(req.query.subject).trim() : undefined;
    const category = parseCategory(req.query.category, { required: false });
    const examType = parseExamType(req.query.examType);
    const year = parseYear(req.query.year);
    const search = req.query.search ? String(req.query.search).trim() : undefined;
    const page = parsePositiveInt(req.query.page, "page", 1);
    const limit = parsePositiveInt(req.query.limit, "limit", 10, 50);

    const { lookupBranch, source, resources, pagination } =
      await resourceRepository.getResources({
        branch,
        semester,
        subject,
        category,
        year,
        examType,
        search,
        page,
        limit,
      });

    res.json({
      status: "ok",
      filters: {
        branch: branch || null,
        lookupBranch,
        semester: semester ?? null,
        subject: subject || null,
        category: category || null,
        examType: examType || null,
        year: year ?? null,
        search: search || null,
      },
      source,
      pagination,
      count: resources.length,
      resources,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listCategories,
  listV2Subjects,
  listResources,
};
