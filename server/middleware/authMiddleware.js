const mongoose = require("mongoose");
const User = require("../models/User");
const { verifyAuthToken } = require("../utils/jwt");
const { ApiError } = require("./errorHandler");

function requireDatabase(_req, _res, next) {
  if (mongoose.connection.readyState !== 1) {
    return next(
      new ApiError(
        503,
        "Database is disconnected. Connect MongoDB to use authentication and admin write operations."
      )
    );
  }
  return next();
}

async function protect(req, _res, next) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return next(
        new ApiError(503, "Database is disconnected. Authentication is unavailable.")
      );
    }

    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return next(new ApiError(401, "Authentication required. Provide a Bearer token."));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new ApiError(401, "Authentication token is missing."));
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token);
    } catch {
      return next(new ApiError(401, "Invalid or expired authentication token."));
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new ApiError(401, "User associated with this token no longer exists."));
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required."));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, "Forbidden: insufficient permissions for this action."));
    }
    return next();
  };
}

module.exports = {
  requireDatabase,
  protect,
  authorize,
};
