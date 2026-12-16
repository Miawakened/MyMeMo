// Account responses must never be reused, including for conditional requests.
function privateApiCache(req, res, next) {
  res.set("Cache-Control", "private, no-store");
  delete req.headers["if-none-match"];
  delete req.headers["if-modified-since"];
  next();
}

module.exports = { privateApiCache };
