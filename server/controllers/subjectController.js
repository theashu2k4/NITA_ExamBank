const fs = require("fs");
const path = require("path");
const Subject = require("../models/Subject");
const Resource = require("../models/Resource");
const { ApiError } = require("../middleware/errorHandler");
const { normalizeBranch, parseSemester } = require("../middleware/validate");
const { resolveLookupBranch } = require("../services/resourceRepository");
const { UPLOADS_DIR } = require("../middleware/upload");

async function deleteResourceFileIfUpload(resource) {
  if (resource.storageType !== "upload" || !resource.fileName) return;
  const targetPath = path.join(UPLOADS_DIR, path.basename(resource.fileName));
  try {
    await fs.promises.unlink(targetPath);
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.warn("Could not remove uploaded file:", err.message);
    }
  }
}

async function createSubject(req, res, next) {
  try {
    const rawBranch = normalizeBranch(req.body.branch);
    const semester = parseSemester(req.body.semester);
    const name = String(req.body.name ?? "").trim();
    const code = String(req.body.code ?? "").trim().toUpperCase();

    if (!name) {
      throw new ApiError(400, "Subject 'name' is required.");
    }
    if (rawBranch === "Common" && semester > 2) {
      throw new ApiError(400, "'Common' branch is only valid for Semesters 1 and 2.");
    }

    const branch = resolveLookupBranch(rawBranch, semester);

    const subject = await Subject.create({
      branch,
      semester,
      name,
      code,
      isActive: true,
    });

    res.status(201).json({
      status: "ok",
      subject,
    });
  } catch (error) {
    next(error);
  }
}

async function updateSubject(req, res, next) {
  try {
    const subject = await Subject.findById(req.params.id);
    if (!subject) {
      throw new ApiError(404, "Subject not found.");
    }

    const previousName = subject.name;

    if (req.body.name !== undefined) {
      const cleanedName = String(req.body.name).trim();
      if (!cleanedName) {
        throw new ApiError(400, "Subject 'name' cannot be empty.");
      }
      subject.name = cleanedName;
    }

    if (req.body.code !== undefined) {
      subject.code = String(req.body.code).trim().toUpperCase();
    }

    if (req.body.isActive !== undefined) {
      subject.isActive = Boolean(req.body.isActive);
    }

    await subject.save();

    if (subject.name !== previousName) {
      await Resource.updateMany(
        { subjectId: subject._id },
        { $set: { subject: subject.name } }
      );
    }

    res.json({
      status: "ok",
      subject,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteSubject(req, res, next) {
  try {
    const subject = await Subject.findById(req.params.id);
    if (!subject) {
      throw new ApiError(404, "Subject not found.");
    }

    const attachedResources = await Resource.find({ subjectId: subject._id });
    const force = req.query.force === "true";

    if (attachedResources.length > 0 && !force) {
      throw new ApiError(
        400,
        `Subject has ${attachedResources.length} resource(s). Pass ?force=true to delete the subject and its resources.`
      );
    }

    if (attachedResources.length > 0) {
      await Promise.all(attachedResources.map(deleteResourceFileIfUpload));
      await Resource.deleteMany({ subjectId: subject._id });
    }

    await subject.deleteOne();

    res.json({
      status: "ok",
      message: "Subject deleted.",
      deletedResourcesCount: attachedResources.length,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createSubject,
  updateSubject,
  deleteSubject,
};
