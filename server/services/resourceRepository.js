const mongoose = require("mongoose");
const Subject = require("../models/Subject");
const Resource = require("../models/Resource");
const { RESOURCE_CATEGORIES } = require("../models/Resource");
const {
  BRANCHES,
  loadLegacyNotesData,
  buildV2SeedPayloads,
} = require("../utils/legacyNotes");

let cachedFallbackV2 = null;

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

function getFallbackV2Data() {
  if (!cachedFallbackV2) {
    const notesData = loadLegacyNotesData();
    cachedFallbackV2 = buildV2SeedPayloads(notesData);
  }
  return cachedFallbackV2;
}

/**
 * Preserves NITA ExamBank's Semester 1 & 2 rule:
 * all branches share "Common" subjects during first year.
 */
function resolveLookupBranch(branch, semester) {
  const semNum = Number(semester);
  if (semNum === 1 || semNum === 2) {
    return "Common";
  }
  return branch;
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getBranches() {
  return BRANCHES;
}

function getCategories() {
  return RESOURCE_CATEGORIES;
}

async function getSubjects({ branch, semester }) {
  const semNum = Number(semester);
  const lookupBranch = resolveLookupBranch(branch, semNum);

  if (isDatabaseConnected()) {
    const docs = await Subject.find({
      branch: lookupBranch,
      semester: semNum,
      isActive: true,
    })
      .sort({ name: 1 })
      .lean();

    return {
      lookupBranch,
      source: "mongodb",
      subjects: docs.map((d) => d.name),
      subjectDetails: docs,
    };
  }

  const docs = getFallbackV2Data()
    .subjects.filter((s) => s.branch === lookupBranch && s.semester === semNum && s.isActive)
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    lookupBranch,
    source: "legacy-fallback",
    subjects: docs.map((d) => d.name),
    subjectDetails: docs,
  };
}

async function getResources({
  branch,
  semester,
  subject,
  category,
  year,
  examType,
  search,
  page = 1,
  limit = 10,
}) {
  const semNum = semester !== undefined ? Number(semester) : undefined;
  const yearNum = year !== undefined ? Number(year) : undefined;
  const lookupBranch =
    branch && semNum !== undefined
      ? resolveLookupBranch(branch, semNum)
      : semNum === 1 || semNum === 2
        ? "Common"
        : branch;

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const skip = (safePage - 1) * safeLimit;

  if (isDatabaseConnected()) {
    const conditions = [];
    if (lookupBranch) conditions.push({ branch: lookupBranch });
    if (semNum !== undefined) conditions.push({ semester: semNum });
    if (subject) conditions.push({ subject });
    if (category) conditions.push({ category });
    if (yearNum !== undefined) conditions.push({ year: yearNum });
    if (examType) conditions.push({ examType });
    if (search) {
      const regex = { $regex: escapeRegex(search), $options: "i" };
      conditions.push({ $or: [{ title: regex }, { subject: regex }] });
    }

    const filter = conditions.length > 0 ? { $and: conditions } : {};

    const [total, resources] = await Promise.all([
      Resource.countDocuments(filter),
      Resource.find(filter)
        .sort({ year: -1, semester: 1, subject: 1, examType: 1, createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / safeLimit));

    return {
      lookupBranch: lookupBranch || null,
      source: "mongodb",
      resources,
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages,
        hasNextPage: safePage < totalPages,
        hasPrevPage: safePage > 1,
      },
    };
  }

  const searchLower = search ? search.toLowerCase() : "";
  const filtered = getFallbackV2Data()
    .resources.filter((doc) => {
      if (lookupBranch && doc.branch !== lookupBranch) return false;
      if (semNum !== undefined && doc.semester !== semNum) return false;
      if (subject && doc.subject !== subject) return false;
      if (category && doc.category !== category) return false;
      if (yearNum !== undefined && doc.year !== yearNum) return false;
      if (examType && doc.examType !== examType) return false;
      if (
        searchLower &&
        !doc.title.toLowerCase().includes(searchLower) &&
        !doc.subject.toLowerCase().includes(searchLower)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const yearDiff = (b.year || 0) - (a.year || 0);
      if (yearDiff !== 0) return yearDiff;
      const semDiff = a.semester - b.semester;
      if (semDiff !== 0) return semDiff;
      const subDiff = a.subject.localeCompare(b.subject);
      if (subDiff !== 0) return subDiff;
      return a.examType.localeCompare(b.examType);
    });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const resources = filtered.slice(skip, skip + safeLimit);

  return {
    lookupBranch: lookupBranch || null,
    source: "legacy-fallback",
    resources,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
  };
}

async function getAllSubjects() {
  if (isDatabaseConnected()) {
    const subjects = await Subject.find({ isActive: true }, { branch: 1, semester: 1, name: 1, code: 1 })
      .sort({ branch: 1, semester: 1, name: 1 })
      .lean();
    return { source: "mongodb", subjects };
  }

  const subjects = [...getFallbackV2Data().subjects].sort(
    (a, b) => a.branch.localeCompare(b.branch) || a.semester - b.semester || a.name.localeCompare(b.name)
  );
  return { source: "legacy-fallback", subjects };
}

module.exports = {
  isDatabaseConnected,
  resolveLookupBranch,
  getBranches,
  getCategories,
  getSubjects,
  getAllSubjects,
  getResources,
};
