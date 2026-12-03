/**
 * CSI • Diocese of Karimnagar • Aler Group
 * Youth Christmas Celebration 2026 — Schedule Table Loader
 * Loads and renders the 8-session table from data/schedule.json
 */

(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var tableBody = document.getElementById('schedule-table-body');
    if (!tableBody) return;

    fetch('data/schedule.json')
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (items) {
        if (!Array.isArray(items) || items.length === 0) return;

        items.sort(function (a, b) {
          return (a.display_order || 0) - (b.display_order || 0);
        });

        renderScheduleTable(tableBody, items);

        if (window.wcpTriggerScrollReveal) {
          setTimeout(window.wcpTriggerScrollReveal, 50);
        }
      })
      .catch(function (err) {
        console.warn('Could not load data/schedule.json:', err);
      });
  });

  function renderScheduleTable(tableBody, items) {
    tableBody.innerHTML = '';
    items.forEach(function (item, idx) {
      if (!item.title) return;
      var tr = document.createElement('tr');
      var orderNum = item.display_order || (idx + 1);
      var orderLabel = String(orderNum).padStart(2, '0');
      var timeText = item.start_time || '';

      var timeCell = timeText
        ? '<span class="xmas-table-time-pill is-primary"><i class="bi bi-clock me-1"></i>' + escapeHTML(timeText) + '</span>'
        : '<span class="xmas-table-star-dot" aria-hidden="true"><i class="bi bi-star-fill text-gold"></i></span>';

      tr.innerHTML =
        '<td class="py-3 ps-3 ps-md-4 text-center"><span class="xmas-table-order-pill">' + escapeHTML(orderLabel) + '</span></td>' +
        '<td class="py-3"><div class="xmas-table-session-title">' + escapeHTML(item.title) + '</div></td>' +
        '<td class="py-3 pe-3 pe-md-4 text-end">' + timeCell + '</td>';

      tableBody.appendChild(tr);
    });
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
