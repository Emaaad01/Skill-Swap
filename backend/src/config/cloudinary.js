// Configures the Cloudinary SDK from CLOUDINARY_URL (cloudinary://<api_key>:<api_secret>@<cloud_name>).
// Optional locally: without it, avatar routes answer 503 and everything else works.
const { v2: cloudinary } = require('cloudinary');
const config = require('./env');

let isConfigured = false;

if (config.cloudinaryUrl) {
  const url = new URL(config.cloudinaryUrl);
  if (url.protocol !== 'cloudinary:' || !url.username || !url.password || !url.hostname) {
    throw new Error('CLOUDINARY_URL must look like cloudinary://<api_key>:<api_secret>@<cloud_name>');
  }
  cloudinary.config({
    cloud_name: url.hostname,
    api_key: decodeURIComponent(url.username),
    api_secret: decodeURIComponent(url.password),
    secure: true,
  });
  isConfigured = true;
}

module.exports = { cloudinary, isConfigured };
