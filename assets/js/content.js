/**
 * CSI Wesley Church Palliwada
 * Christmas Celebration 2026 — Content Loader
 * Binds active metadata from data/retreat.json onto index.html
 */

(function () {
  'use strict';

  function applyContent(selector, text) {
    if (!text) return;
    document.querySelectorAll(selector).forEach(function (el) {
      el.textContent = text;
    });
  }

  function fetchRetreatWithRetry(attempt) {
    return fetch('data/retreat.json')
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .catch(function (err) {
        if (attempt < 2) {
          return new Promise(function (resolve) {
            setTimeout(function () {
              resolve(fetchRetreatWithRetry(attempt + 1));
            }, 450 * (attempt + 1));
          });
        }
        throw err;
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (window.__WCP_MAINTENANCE__) return;
    fetchRetreatWithRetry(0)
      .then(function (retreat) {
        if (!retreat) return;
        applyContent('[data-retreat="title"]', retreat.title);
        applyContent('[data-retreat="theme"]', retreat.theme);
        applyContent('[data-retreat="verse"]', retreat.scripture_verse);
        applyContent('[data-retreat="date"]', retreat.date);
        applyContent('[data-retreat="venue"]', retreat.venue);
      })
      .catch(function (err) {
        console.warn('Could not load data/retreat.json:', err);
      });
  });
})();
