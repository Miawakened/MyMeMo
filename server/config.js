
const path = require("path");

require("dotenv").config({
  path: path.join(__dirname, ".env"),
});

module.exports = {
  port: Number(process.env.PORT || 5000),
  databaseUrl: process.env.DATABASE_URL || "",
  sessionSecret: process.env.SESSION_SECRET || "",
  emailProvider: process.env.EMAIL_PROVIDER || "not-configured",
  emailFrom: process.env.EMAIL_FROM || "",
  supportEmail: process.env.SUPPORT_EMAIL || "",
  emailApiKey: process.env.EMAIL_API_KEY || "",
  imageStorage: process.env.IMAGE_STORAGE || "local",
  r2AccountId: process.env.R2_ACCOUNT_ID || "",
  r2BucketName: process.env.R2_BUCKET_NAME || "",
  r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || "",
  r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  webOrigin: process.env.WEB_ORIGIN || "http://localhost:3000",
};