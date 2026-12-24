/**
 * Centralized Maintenance Mode Configuration (Node.js + Browser Static Site)
 * CSI Wesley Church, Palliwada
 *
 * Toggle MAINTENANCE_MODE below to enable/disable temporary maintenance mode:
 *   - true  -> displays only the full-screen maintenance page across all public routes
 *   - false -> restores the complete original website automatically
 *
 * Optional server environment variable overrides (when running node server.js):
 *   - MAINTENANCE_MODE=true|false      (overrides default constant below)
 *   - MAINTENANCE_PREVIEW_KEY=<secret> (authorized dev preview via /?preview=<secret>;
 *                                       visit /?preview=off to clear preview cookie)
 */

(function (global) {
  'use strict';

  var MAINTENANCE_MODE = true;

  function isMaintenanceModeEnabled() {
    if (typeof process !== 'undefined' && process && process.env) {
      var envOverride = String(process.env.MAINTENANCE_MODE || '').trim().toLowerCase();
      if (envOverride === 'true' || envOverride === '1') return true;
      if (envOverride === 'false' || envOverride === '0') return false;
    }
    return MAINTENANCE_MODE === true;
  }

  function getPreviewKey() {
    if (typeof process !== 'undefined' && process && process.env) {
      return String(process.env.MAINTENANCE_PREVIEW_KEY || '').trim();
    }
    return '';
  }

  global.MAINTENANCE_MODE = isMaintenanceModeEnabled();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      MAINTENANCE_MODE: MAINTENANCE_MODE,
      isMaintenanceModeEnabled: isMaintenanceModeEnabled,
      getPreviewKey: getPreviewKey
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
