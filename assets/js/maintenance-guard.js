/**
 * Static-Site Maintenance Mode Guard
 * Runs synchronously in <head> right after maintenance-config.js so static hosts
 * (like Render Static Sites) display only the church maintenance page with zero flash.
 * Does nothing when MAINTENANCE_MODE = false.
 */

(function () {
  'use strict';

  if (window.MAINTENANCE_MODE !== true) {
    window.__WCP_MAINTENANCE__ = false;
    return;
  }

  window.__WCP_MAINTENANCE__ = true;
  document.title = 'Under Maintenance — CSI Wesley Church, Palliwada';

  var style = document.createElement('style');
  style.id = 'wcp-maintenance-style';
  style.textContent = [
    ':root { color-scheme: light only !important; }',
    'html, body { margin: 0 !important; padding: 0 !important; min-height: 100% !important; overflow-x: hidden !important; background: #3A0409 !important; }',
    'body > :not(#wcp-maintenance-root) { display: none !important; }',
    'body.pv-modal-open { overflow: auto !important; }',
    '#wcp-maintenance-root {',
    '  position: fixed; inset: 0; z-index: 2147483647;',
    '  display: flex; align-items: center; justify-content: center;',
    '  padding: clamp(18px, 4vw, 36px); overflow-y: auto;',
    '  background:',
    '    radial-gradient(circle at 20% 18%, rgba(230, 200, 117, 0.14) 0%, transparent 42%),',
    '    radial-gradient(circle at 82% 80%, rgba(230, 200, 117, 0.12) 0%, transparent 44%),',
    '    linear-gradient(155deg, #3A0409 0%, #5E0A12 52%, #3A0409 100%);',
    '  font-family: Georgia, "Times New Roman", serif; color: #2C0B0E;',
    '  -webkit-font-smoothing: antialiased;',
    '}',
    '#wcp-maintenance-root *, #wcp-maintenance-root *::before, #wcp-maintenance-root *::after { box-sizing: border-box; }',
    '.wcp-maint-card {',
    '  position: relative; width: 100%; max-width: 540px; margin: auto 0;',
    '  background: #FFFFFF; border-radius: 28px;',
    '  padding: clamp(32px, 6vw, 48px) clamp(24px, 5vw, 44px);',
    '  text-align: center; border: 1.5px solid rgba(230, 200, 117, 0.78);',
    '  box-shadow: 0 28px 70px rgba(15, 0, 2, 0.55), 0 0 0 6px rgba(230, 200, 117, 0.12);',
    '}',
    '.wcp-maint-card::before {',
    '  content: ""; position: absolute; inset: 10px; border-radius: 20px;',
    '  border: 1px solid rgba(212, 175, 55, 0.28); pointer-events: none;',
    '}',
    '.wcp-maint-emblem {',
    '  position: relative; width: 108px; height: 108px; margin: 0 auto 20px;',
    '  display: grid; place-items: center;',
    '}',
    '.wcp-maint-halo {',
    '  position: absolute; inset: -6px; border-radius: 50%;',
    '  border: 2px solid rgba(230, 200, 117, 0.55);',
    '  animation: wcp-maint-pulse 2.8s ease-in-out infinite;',
    '}',
    '.wcp-maint-logo {',
    '  position: relative; z-index: 2; width: 96px; height: 96px; border-radius: 50%;',
    '  object-fit: cover; border: 2.5px solid #E6C875; background: #FFFFFF;',
    '  box-shadow: 0 8px 22px rgba(74, 6, 11, 0.22);',
    '}',
    '.wcp-maint-divider {',
    '  display: flex; align-items: center; justify-content: center; gap: 12px;',
    '  margin: 0 auto 18px; max-width: 220px;',
    '}',
    '.wcp-maint-divider::before, .wcp-maint-divider::after {',
    '  content: ""; flex: 1; height: 1px;',
    '  background: linear-gradient(90deg, transparent, #E6C875, transparent);',
    '}',
    '.wcp-maint-cross { color: #B88F29; font-size: 1.05rem; line-height: 1; }',
    '.wcp-maint-h1 {',
    '  margin: 0 0 18px; font-family: Georgia, "Times New Roman", serif;',
    '  font-size: clamp(1.8rem, 5vw, 2.35rem); font-weight: 700;',
    '  line-height: 1.2; color: #5E0A12; letter-spacing: 0.01em;',
    '}',
    '.wcp-maint-msg {',
    '  margin: 0 0 12px; font-size: clamp(1.02rem, 2.6vw, 1.14rem);',
    '  line-height: 1.65; color: #5C4346;',
    '}',
    '.wcp-maint-msg--last { margin-bottom: 22px; }',
    '.wcp-maint-indicator {',
    '  display: flex; flex-direction: column; align-items: center; gap: 10px;',
    '  margin: 4px auto 24px; max-width: 260px;',
    '}',
    '.wcp-maint-bar {',
    '  position: relative; width: 100%; height: 5px; border-radius: 999px;',
    '  background: rgba(94, 10, 18, 0.1); overflow: hidden;',
    '}',
    '.wcp-maint-bar::after {',
    '  content: ""; position: absolute; top: 0; left: -42%; width: 42%; height: 100%;',
    '  border-radius: 999px;',
    '  background: linear-gradient(90deg, #B88F29, #FFE8A3, #B88F29);',
    '  animation: wcp-maint-glide 2s ease-in-out infinite;',
    '}',
    '.wcp-maint-dots { display: inline-flex; align-items: center; gap: 6px; }',
    '.wcp-maint-dots span {',
    '  width: 7px; height: 7px; border-radius: 50%; background: #B88F29;',
    '  animation: wcp-maint-dot 1.5s ease-in-out infinite;',
    '}',
    '.wcp-maint-dots span:nth-child(2) { animation-delay: 0.2s; }',
    '.wcp-maint-dots span:nth-child(3) { animation-delay: 0.4s; }',
    '.wcp-maint-blessing { margin: 0 0 8px; font-size: clamp(1.1rem, 2.8vw, 1.24rem); font-weight: 700; color: #5E0A12; }',
    '.wcp-maint-sig { margin: 0; font-size: clamp(0.95rem, 2.4vw, 1.05rem); color: #B88F29; font-weight: 600; letter-spacing: 0.02em; }',
    '@keyframes wcp-maint-pulse { 0%,100% { transform: scale(1); opacity: .65; } 50% { transform: scale(1.08); opacity: .22; } }',
    '@keyframes wcp-maint-glide { 0% { left: -42%; } 100% { left: 100%; } }',
    '@keyframes wcp-maint-dot { 0%,80%,100% { transform: scale(.75); opacity: .4; } 40% { transform: scale(1.15); opacity: 1; } }',
    '@media (prefers-reduced-motion: reduce) {',
    '  .wcp-maint-halo, .wcp-maint-bar::after, .wcp-maint-dots span { animation: none !important; }',
    '  .wcp-maint-bar::after { left: 0; width: 100%; }',
    '  .wcp-maint-dots span { opacity: .85; }',
    '}'
  ].join('\n');

  document.head.appendChild(style);

  function mountMaintenancePage() {
    if (document.getElementById('wcp-maintenance-root')) return;
    if (!document.body) return;
    var root = document.createElement('div');
    root.id = 'wcp-maintenance-root';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    root.innerHTML =
      '<main class="wcp-maint-card">' +
        '<div class="wcp-maint-emblem">' +
          '<span class="wcp-maint-halo" aria-hidden="true"></span>' +
          '<img class="wcp-maint-logo" src="assets/images/wesley-palliwada-logo.jpg" alt="CSI Wesley Church, Palliwada Logo" width="96" height="96">' +
        '</div>' +
        '<div class="wcp-maint-divider" aria-hidden="true"><span class="wcp-maint-cross">&#10013;</span></div>' +
        '<h1 class="wcp-maint-h1">Praise the Lord! &#x1F64F;</h1>' +
        '<p class="wcp-maint-msg">Our website is temporarily under maintenance.</p>' +
        '<p class="wcp-maint-msg">Please visit again after some time.</p>' +
        '<p class="wcp-maint-msg wcp-maint-msg--last">Thank you for your patience.</p>' +
        '<div class="wcp-maint-indicator" aria-hidden="true">' +
          '<div class="wcp-maint-bar"></div>' +
          '<div class="wcp-maint-dots"><span></span><span></span><span></span></div>' +
        '</div>' +
        '<p class="wcp-maint-blessing"><strong>God bless you!</strong></p>' +
        '<p class="wcp-maint-sig">&mdash; CSI Wesley Church, Palliwada</p>' +
      '</main>';
    document.body.innerHTML = '';
    document.body.appendChild(root);
    document.body.classList.remove('pv-modal-open');
    document.documentElement.classList.remove('pv-modal-open');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountMaintenancePage);
  } else {
    mountMaintenancePage();
  }
})();
