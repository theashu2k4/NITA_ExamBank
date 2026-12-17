const fs = require("fs");
const path = require("path");
const Subject = require("../models/Subject");
const Resource = require("../models/Resource");
const resourceRepository = require("../services/resourceRepository");
const { ApiError } = require("../middleware/errorHandler");
const { UPLOADS_DIR } = require("../middleware/upload");
const {
  normalizeBranch,
  parseSemester,
  parseCategory,
  parseExamType,
  parseYear,
  parsePositiveInt,
  isValidHttpUrl,
} = require("../middleware/validate");

async function removeFileSafe(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.warn("Could not remove file:", err.message);
    }
  }
}

async function removeOwnedUpload(resource) {
  if (resource && resource.storageType === "upload" && resource.fileName) {
    await removeFileSafe(path.join(UPLOADS_DIR, path.basename(resource.fileName)));
  }
}

function listBranches(_req, res) {
  const branches = resourceRepository.getBranches();
  res.json({
    status: "ok",
    count: branches.length,
    branches,
  });
}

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

async function listAllV2Subjects(_req, res, next) {
  try {
    const { source, subjects } = await resourceRepository.getAllSubjects();
    res.json({
      status: "ok",
      source,
      count: subjects.length,
      subjects,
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

async function createResource(req, res, next) {
  try {
    const rawBranch = normalizeBranch(req.body.branch);
    const semester = parseSemester(req.body.semester);
    const subjectName = String(req.body.subject ?? "").trim();
    const category = parseCategory(req.body.category, { required: true });
    const title = String(req.body.title ?? "").trim();
    const examType = parseExamType(req.body.examType) || "N/A";
    const year = parseYear(req.body.year);

    if (!subjectName) {
      throw new ApiError(400, "Field 'subject' is required.");
    }
    if (!title) {
      throw new ApiError(400, "Field 'title' is required.");
    }
    if (rawBranch === "Common" && semester > 2) {
      throw new ApiError(400, "'Common' branch is only valid for Semesters 1 and 2.");
    }

    const rawUrl = req.body.url ? String(req.body.url).trim() : "";
    if (!req.file && !rawUrl) {
      throw new ApiError(400, "Provide either a PDF file upload or a valid URL.");
    }
    if (!req.file && !isValidHttpUrl(rawUrl)) {
      throw new ApiError(400, "URL must start with http:// or https://.");
    }

    const branch = resourceRepository.resolveLookupBranch(rawBranch, semester);
    const subjectDoc = await Subject.findOne({
      branch,
      semester,
      name: subjectName,
    });

    if (!subjectDoc) {
      throw new ApiError(
        404,
        `Subject '${subjectName}' not found for ${branch} Semester ${semester}. Create the subject first.`
      );
    }

    const resourceData = {
      subjectId: subjectDoc._id,
      branch,
      semester,
      subject: subjectDoc.name,
      category,
      title,
      examType,
      year,
      storageType: req.file ? "upload" : "drive",
      url: req.file ? `/uploads/${req.file.filename}` : rawUrl,
      fileName: req.file ? req.file.filename : "",
      mimeType: req.file ? req.file.mimetype : "",
      fileSize: req.file ? req.file.size : 0,
      uploadedBy: req.user._id,
    };

    const resource = await Resource.create(resourceData);

    res.status(201).json({
      status: "ok",
      resource,
    });
  } catch (error) {
    if (req.file) {
      await removeFileSafe(req.file.path);
    }
    next(error);
  }
}

async function updateResource(req, res, next) {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) {
      throw new ApiError(404, "Resource not found.");
    }

    if (req.body.title !== undefined) {
      const cleanedTitle = String(req.body.title).trim();
      if (!cleanedTitle) {
        throw new ApiError(400, "Field 'title' cannot be empty.");
      }
      resource.title = cleanedTitle;
    }

    if (req.body.category !== undefined) {
      resource.category = parseCategory(req.body.category, { required: true });
    }

    if (req.body.examType !== undefined) {
      resource.examType = parseExamType(req.body.examType) || "N/A";
    }

    if (req.body.year !== undefined) {
      resource.year = req.body.year === "" || req.body.year === null
        ? undefined
        : parseYear(req.body.year);
    }

    const previousUpload =
      resource.storageType === "upload" ? resource.fileName : "";

    if (req.file) {
      resource.storageType = "upload";
      resource.url = `/uploads/${req.file.filename}`;
      resource.fileName = req.file.filename;
      resource.mimeType = req.file.mimetype;
      resource.fileSize = req.file.size;
    } else if (req.body.url !== undefined) {
      const cleanedUrl = String(req.body.url).trim();
      if (!isValidHttpUrl(cleanedUrl)) {
        throw new ApiError(400, "URL must start with http:// or https://.");
      }
      resource.storageType = "drive";
      resource.url = cleanedUrl;
      resource.fileName = "";
      resource.mimeType = "";
      resource.fileSize = 0;
    }

    await resource.save();

    if (previousUpload && previousUpload !== resource.fileName) {
      await removeFileSafe(path.join(UPLOADS_DIR, path.basename(previousUpload)));
    }

    res.json({
      status: "ok",
      resource,
    });
  } catch (error) {
    if (req.file) {
      await removeFileSafe(req.file.path);
    }
    next(error);
  }
}

async function deleteResource(req, res, next) {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) {
      throw new ApiError(404, "Resource not found.");
    }

    await resource.deleteOne();
    await removeOwnedUpload(resource);

    res.json({
      status: "ok",
      message: "Resource deleted.",
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listBranches,
  listCategories,
  listV2Subjects,
  listAllV2Subjects,
  listResources,
  createResource,
  updateResource,
  deleteResource,
};
