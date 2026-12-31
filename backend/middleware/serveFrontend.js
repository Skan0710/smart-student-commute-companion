/**
 * Serves the built browser app from the API's own address, so one server is all
 * a deployment needs. Pages get the headers the build wrote for them, not the
 * API's "load nothing" policy.
 */
const fs = require('fs');
const path = require('path');
const express = require('express');

/** The `/*` block of the build's `_headers` file */
function pageHeaders(folder) {
  const file = path.join(folder, '_headers');
  if (!fs.existsSync(file)) return {};
  const headers = {};
  let inBlock = false;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^\S/.test(line)) inBlock = line.trim() === '/*';
    else if (inBlock) {
      const match = /^\s+([A-Za-z-]+):\s*(.+)$/.exec(line);
      // HSTS is left to securityHeaders, which only sends it over HTTPS
      if (match && match[1] !== 'Strict-Transport-Security') headers[match[1]] = match[2];
    }
  }
  return headers;
}

function serveFrontend(folder) {
  const headers = pageHeaders(folder);
  const assets = `${path.sep}assets${path.sep}`;
  const files = express.static(folder, {
    setHeaders(res, file) {
      res.setHeader('Cache-Control', file.includes(assets) ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
  });

  return (req, res, next) => {
    const isPage = (req.method === 'GET' || req.method === 'HEAD') && !/^\/(api|socket\.io|health)(\/|$)/.test(req.path);
    if (!isPage) return next();
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    files(req, res, () => {
      const missing = path.join(folder, '404.html');
      if (fs.existsSync(missing)) return res.status(404).sendFile(missing);
      return next();
    });
  };
}

module.exports = { serveFrontend, pageHeaders };
