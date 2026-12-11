const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { signAuthToken } = require("../utils/jwt");
const { ApiError } = require("../middleware/errorHandler");
const { normalizeBranch, parseSemester } = require("../middleware/validate");

async function register(req, res, next) {
  try {
    const name = String(req.body.name ?? "").trim();
    const email = String(req.body.email ?? "").trim().toLowerCase();
    const password = String(req.body.password ?? "");

    if (!name || name.length < 2) {
      throw new ApiError(400, "Name must be at least 2 characters.");
    }
    if (!email) {
      throw new ApiError(400, "Email is required.");
    }
    if (password.length < 6) {
      throw new ApiError(400, "Password must be at least 6 characters.");
    }

    const branch =
      req.body.branch !== undefined && req.body.branch !== ""
        ? normalizeBranch(req.body.branch)
        : "";
    if (branch === "Common") {
      throw new ApiError(400, "Student profile branch cannot be 'Common'.");
    }

    const semester =
      req.body.semester !== undefined && req.body.semester !== "" && req.body.semester !== null
        ? parseSemester(req.body.semester)
        : null;

    const existing = await User.findOne({ email });
    if (existing) {
      throw new ApiError(409, "An account with this email already exists.");
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Public signup always assigns 'student' role to prevent privilege escalation.
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: "student",
      branch,
      semester,
    });

    const token = signAuthToken(user);

    res.status(201).json({
      status: "ok",
      token,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const email = String(req.body.email ?? "").trim().toLowerCase();
    const password = String(req.body.password ?? "");

    if (!email || !password) {
      throw new ApiError(400, "Email and password are required.");
    }

    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user) {
      throw new ApiError(401, "Invalid email or password.");
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new ApiError(401, "Invalid email or password.");
    }

    const token = signAuthToken(user);

    res.json({
      status: "ok",
      token,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    next(error);
  }
}

function getCurrentUser(req, res) {
  res.json({
    status: "ok",
    user: req.user.toSafeJSON(),
  });
}

module.exports = {
  register,
  login,
  getCurrentUser,
};
