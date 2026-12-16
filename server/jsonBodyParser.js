const express = require("express");

const defaultJsonParser = express.json({ limit: "10kb" });

function isGuestImportRequest(req) {
  const normalizedPath = req.path.replace(/\/+$/, "").toLowerCase();
  return req.method === "POST" && normalizedPath === "/api/auth/import-guest-data";
}

function jsonBodyParser(req, res, next) {
  if (isGuestImportRequest(req)) {
    // The auth route installs its 10 MB parser after requireAuth. Leave the
    // request stream untouched here so unauthenticated payloads are not read.
    return next();
  }

  return defaultJsonParser(req, res, next);
}

module.exports = { isGuestImportRequest, jsonBodyParser };
