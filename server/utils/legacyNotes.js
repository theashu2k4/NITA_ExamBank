const fs = require("fs");
const path = require("path");
const vm = require("vm");

const LEGACY_DATA_PATH = path.resolve(__dirname, "..", "..", "notes-data.js");

const BRANCHES = [
  { code: "CSE", name: "Computer Science and Engineering" },
  { code: "ECE", name: "Electronics and Communication Engineering" },
  { code: "EIE", name: "Electronics and Instrumentation Engineering" },
  { code: "EE", name: "Electrical Engineering" },
  { code: "CE", name: "Civil Engineering" },
  { code: "ME", name: "Mechanical Engineering" },
  { code: "CH", name: "Chemical Engineering" },
  { code: "PE", name: "Production Engineering" },
  { code: "BE", name: "Bio Engineering" },
];

const VALID_BRANCH_CODES = new Set(BRANCHES.map((b) => b.code));

/**
 * Safely reads the legacy notes-data.js file and extracts its notesData object
 * without modifying the original static website file.
 */
function loadLegacyNotesData(filePath = LEGACY_DATA_PATH) {
  const code = fs.readFileSync(filePath, "utf8");
  const sandbox = { module: { exports: {} } };
  vm.runInNewContext(`${code}\nmodule.exports = notesData;`, sandbox);
  return sandbox.module.exports;
}

function normalizeLink(value) {
  if (!value || value === "#") return "";
  return String(value).trim();
}

/**
 * Flattens notesData[branch][semester][subject][year] into an array of
 * Paper documents ready for MongoDB or offline fallback queries.
 */
function buildPaperDocuments(notesData) {
  const documents = [];
  let activeLinksCount = 0;

  for (const [branch, semesters] of Object.entries(notesData)) {
    for (const [semester, subjects] of Object.entries(semesters)) {
      for (const [subject, years] of Object.entries(subjects)) {
        for (const [year, exams] of Object.entries(years)) {
          const midTermUrl = normalizeLink(exams["Mid Term"]);
          const endTermUrl = normalizeLink(exams["End Term"]);

          if (midTermUrl) activeLinksCount++;
          if (endTermUrl) activeLinksCount++;

          documents.push({
            branch: branch.trim(),
            semester: Number(semester),
            subject: subject.trim(),
            year: Number(year),
            midTermUrl,
            endTermUrl,
          });
        }
      }
    }
  }

  return { documents, activeLinksCount };
}

module.exports = {
  LEGACY_DATA_PATH,
  BRANCHES,
  VALID_BRANCH_CODES,
  loadLegacyNotesData,
  normalizeLink,
  buildPaperDocuments,
};
