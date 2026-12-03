const { VALID_BRANCH_CODES } = require("../utils/legacyNotes");
const { ApiError } = require("../middleware/errorHandler");
const paperRepository = require("../services/paperRepository");

function normalizeBranch(rawBranch) {
  const cleaned = String(rawBranch || "").trim().toUpperCase();
  if (!cleaned) {
    throw new ApiError(400, "Query parameter 'branch' is required.");
  }
  if (cleaned === "COMMON") {
    return "Common";
  }
  if (!VALID_BRANCH_CODES.has(cleaned)) {
    throw new ApiError(
      400,
      `Invalid branch '${rawBranch}'. Valid branches: ${Array.from(VALID_BRANCH_CODES).join(", ")}.`
    );
  }
  return cleaned;
}

function parseSemester(rawSemester) {
  const semNum = Number(rawSemester);
  if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
    throw new ApiError(400, "Query parameter 'semester' must be an integer between 1 and 8.");
  }
  return semNum;
}

function parseYear(rawYear) {
  const yearNum = Number(rawYear);
  if (!Number.isInteger(yearNum) || yearNum < 2000 || yearNum > 2100) {
    throw new ApiError(400, "Query parameter 'year' must be a valid 4-digit year.");
  }
  return yearNum;
}

function listBranches(_req, res) {
  const branches = paperRepository.getBranches();
  res.json({
    status: "ok",
    count: branches.length,
    branches,
  });
}

async function listSubjects(req, res, next) {
  try {
    const branch = normalizeBranch(req.query.branch);
    const semester = parseSemester(req.query.semester);

    const { lookupBranch, source, subjects } = await paperRepository.getSubjects({
      branch,
      semester,
    });

    res.json({
      status: "ok",
      branch,
      lookupBranch,
      semester,
      source,
      count: subjects.length,
      subjects,
    });
  } catch (error) {
    next(error);
  }
}

async function listPapers(req, res, next) {
  try {
    const rawBranch = req.query.branch;
    const rawSemester = req.query.semester;
    const subject = req.query.subject ? String(req.query.subject).trim() : undefined;
    const search = req.query.search ? String(req.query.search).trim() : undefined;
    const availableOnly = req.query.availableOnly === "true";

    const branch = rawBranch !== undefined && rawBranch !== "" ? normalizeBranch(rawBranch) : undefined;
    const semester =
      rawSemester !== undefined && rawSemester !== "" ? parseSemester(rawSemester) : undefined;
    const year =
      req.query.year !== undefined && req.query.year !== "" ? parseYear(req.query.year) : undefined;

    if (!search && !(branch && semester !== undefined)) {
      throw new ApiError(
        400,
        "Provide both 'branch' and 'semester', or provide a 'search' query parameter."
      );
    }

    const { lookupBranch, source, papers } = await paperRepository.getPapers({
      branch,
      semester,
      subject,
      year,
      search,
      availableOnly,
    });

    res.json({
      status: "ok",
      branch: branch || null,
      lookupBranch,
      semester: semester ?? null,
      subject: subject || null,
      source,
      count: papers.length,
      papers,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listBranches,
  listSubjects,
  listPapers,
};
