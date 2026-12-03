const mongoose = require("mongoose");
const Paper = require("../models/Paper");
const {
  BRANCHES,
  loadLegacyNotesData,
  buildPaperDocuments,
} = require("../utils/legacyNotes");

let cachedFallbackPapers = null;

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Loads and caches flattened legacy records in memory when MongoDB is offline.
 */
function getFallbackPapers() {
  if (!cachedFallbackPapers) {
    const notesData = loadLegacyNotesData();
    cachedFallbackPapers = buildPaperDocuments(notesData).documents;
  }
  return cachedFallbackPapers;
}

/**
 * Preserves NITA ExamBank's rule: Semesters 1 and 2 share "Common" subjects
 * regardless of which engineering branch the student selected.
 */
function resolveLookupBranch(branch, semester) {
  const semNum = Number(semester);
  if (semNum === 1 || semNum === 2) {
    return "Common";
  }
  return branch;
}

function getBranches() {
  return BRANCHES;
}

async function getSubjects({ branch, semester }) {
  const semNum = Number(semester);
  const lookupBranch = resolveLookupBranch(branch, semNum);

  if (isDatabaseConnected()) {
    const subjects = await Paper.distinct("subject", {
      branch: lookupBranch,
      semester: semNum,
    });
    return {
      lookupBranch,
      source: "mongodb",
      subjects: subjects.sort((a, b) => a.localeCompare(b)),
    };
  }

  const subjectSet = new Set();
  for (const doc of getFallbackPapers()) {
    if (doc.branch === lookupBranch && doc.semester === semNum) {
      subjectSet.add(doc.subject);
    }
  }

  return {
    lookupBranch,
    source: "legacy-fallback",
    subjects: Array.from(subjectSet).sort((a, b) => a.localeCompare(b)),
  };
}

async function getPapers({ branch, semester, subject, year, search, availableOnly }) {
  const semNum = semester !== undefined ? Number(semester) : undefined;
  const yearNum = year !== undefined ? Number(year) : undefined;
  const lookupBranch =
    branch && semNum !== undefined
      ? resolveLookupBranch(branch, semNum)
      : semNum === 1 || semNum === 2
        ? "Common"
        : branch;

  if (isDatabaseConnected()) {
    const conditions = [];
    if (lookupBranch) conditions.push({ branch: lookupBranch });
    if (semNum !== undefined) conditions.push({ semester: semNum });
    if (subject) conditions.push({ subject });
    if (yearNum !== undefined) conditions.push({ year: yearNum });
    if (search) conditions.push({ subject: { $regex: escapeRegex(search), $options: "i" } });
    if (availableOnly) {
      conditions.push({ $or: [{ midTermUrl: { $ne: "" } }, { endTermUrl: { $ne: "" } }] });
    }

    const filter = conditions.length > 0 ? { $and: conditions } : {};

    const papers = await Paper.find(filter)
      .sort({ year: -1, semester: 1, subject: 1 })
      .lean();

    return {
      lookupBranch: lookupBranch || null,
      source: "mongodb",
      papers,
    };
  }

  const searchLower = search ? search.toLowerCase() : "";
  const papers = getFallbackPapers()
    .filter((doc) => {
      if (lookupBranch && doc.branch !== lookupBranch) return false;
      if (semNum !== undefined && doc.semester !== semNum) return false;
      if (subject && doc.subject !== subject) return false;
      if (yearNum !== undefined && doc.year !== yearNum) return false;
      if (searchLower && !doc.subject.toLowerCase().includes(searchLower)) return false;
      if (availableOnly && !doc.midTermUrl && !doc.endTermUrl) return false;
      return true;
    })
    .sort((a, b) => b.year - a.year || a.semester - b.semester || a.subject.localeCompare(b.subject));

  return {
    lookupBranch: lookupBranch || null,
    source: "legacy-fallback",
    papers,
  };
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = {
  isDatabaseConnected,
  resolveLookupBranch,
  getBranches,
  getSubjects,
  getPapers,
};
