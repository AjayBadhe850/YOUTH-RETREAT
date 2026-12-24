/**
 * Centralized Maintenance Mode Configuration
 * CSI Wesley Church, Palliwada
 *
 * Toggle MAINTENANCE_MODE below to enable/disable temporary maintenance mode:
 *   - true  -> shows only the full-screen maintenance page across all public routes (HTTP 503)
 *   - false -> restores the complete original website automatically
 *
 * Optional environment variable overrides (recommended for production/Render):
 *   - MAINTENANCE_MODE=true|false     (overrides the default constant below without editing code)
 *   - MAINTENANCE_PREVIEW_KEY=<secret> (enables authorized developer preview via /?preview=<secret>;
 *                                       visit /?preview=off to clear the preview cookie)
 */

const MAINTENANCE_MODE = true;

function isMaintenanceModeEnabled() {
  const envOverride = String(process.env.MAINTENANCE_MODE || '').trim().toLowerCase();
  if (envOverride === 'true' || envOverride === '1') return true;
  if (envOverride === 'false' || envOverride === '0') return false;
  return MAINTENANCE_MODE === true;
}

function getPreviewKey() {
  return String(process.env.MAINTENANCE_PREVIEW_KEY || '').trim();
}

module.exports = {
  MAINTENANCE_MODE,
  isMaintenanceModeEnabled,
  getPreviewKey
};
