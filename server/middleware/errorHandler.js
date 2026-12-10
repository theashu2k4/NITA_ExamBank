const multer = require("multer");

class ApiError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    if (details) this.details = details;
  }
}

function notFoundHandler(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === "LIMIT_FILE_SIZE") {
      message = "Uploaded PDF exceeds the 10 MB size limit.";
    }
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((e) => e.message)
      .join(" ");
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for '${err.path}'.`;
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "A matching record already exists.";
  }

  const payload = {
    status: "error",
    message,
  };
  if (err.details) {
    payload.details = err.details;
  }

  res.status(statusCode).json(payload);
}

module.exports = {
  ApiError,
  notFoundHandler,
  errorHandler,
};
