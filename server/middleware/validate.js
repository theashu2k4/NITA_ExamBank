const { VALID_BRANCH_CODES } = require("../utils/legacyNotes");
const { RESOURCE_CATEGORIES, EXAM_TYPES } = require("../models/Resource");
const { ApiError } = require("./errorHandler");

const CATEGORY_LOOKUP = new Map(
  RESOURCE_CATEGORIES.map((cat) => [cat.toLowerCase(), cat])
);
const EXAM_TYPE_LOOKUP = new Map(
  EXAM_TYPES.map((exam) => [exam.toLowerCase(), exam])
);

function normalizeBranch(rawBranch, { required = true } = {}) {
  const cleaned = String(rawBranch ?? "").trim().toUpperCase();
  if (!cleaned) {
    if (required) {
      throw new ApiError(400, "Parameter 'branch' is required.");
    }
    return undefined;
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

function parseSemester(rawSemester, { required = true } = {}) {
  if (rawSemester === undefined || rawSemester === "") {
    if (required) {
      throw new ApiError(400, "Parameter 'semester' is required.");
    }
    return undefined;
  }

  const semNum = Number(rawSemester);
  if (!Number.isInteger(semNum) || semNum < 1 || semNum > 8) {
    throw new ApiError(400, "Parameter 'semester' must be an integer between 1 and 8.");
  }
  return semNum;
}

function parseCategory(rawCategory, { required = false } = {}) {
  const cleaned = String(rawCategory ?? "").trim();
  if (!cleaned) {
    if (required) {
      throw new ApiError(400, "Parameter 'category' is required.");
    }
    return undefined;
  }

  const matched = CATEGORY_LOOKUP.get(cleaned.toLowerCase());
  if (!matched) {
    throw new ApiError(
      400,
      `Invalid category '${rawCategory}'. Valid categories: ${RESOURCE_CATEGORIES.join(", ")}.`
    );
  }
  return matched;
}

function parseExamType(rawExamType) {
  const cleaned = String(rawExamType ?? "").trim();
  if (!cleaned) return undefined;

  const matched = EXAM_TYPE_LOOKUP.get(cleaned.toLowerCase());
  if (!matched) {
    throw new ApiError(
      400,
      `Invalid examType '${rawExamType}'. Valid values: ${EXAM_TYPES.join(", ")}.`
    );
  }
  return matched;
}

function parseYear(rawYear) {
  if (rawYear === undefined || rawYear === "") return undefined;

  const yearNum = Number(rawYear);
  if (!Number.isInteger(yearNum) || yearNum < 2000 || yearNum > 2100) {
    throw new ApiError(400, "Parameter 'year' must be an integer between 2000 and 2100.");
  }
  return yearNum;
}

function parsePositiveInt(rawValue, fieldName, defaultValue, maxValue) {
  if (rawValue === undefined || rawValue === "") return defaultValue;

  const num = Number(rawValue);
  if (!Number.isInteger(num) || num < 1) {
    throw new ApiError(400, `Parameter '${fieldName}' must be a positive integer.`);
  }
  return maxValue ? Math.min(maxValue, num) : num;
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

module.exports = {
  normalizeBranch,
  parseSemester,
  parseCategory,
  parseExamType,
  parseYear,
  parsePositiveInt,
  isValidHttpUrl,
};
