/**
 * CSI • Diocese of Karimnagar • Aler Group
 * Youth Christmas Celebration 2026 — Content Loader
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

  function renderInvitedBy(invitedList) {
    var cardListEl = document.getElementById('countdown-invited-by-list');
    if (!cardListEl || !Array.isArray(invitedList) || invitedList.length === 0) return;

    cardListEl.textContent = '';
    invitedList.forEach(function (entry) {
      var row = document.createElement('div');
      var nameStrong = document.createElement('strong');
      nameStrong.textContent = entry.name || '';
      var desigSpan = document.createElement('span');
      desigSpan.className = 'text-muted';
      desigSpan.textContent = ' \u2013 ' + (entry.designation || '');
      row.appendChild(nameStrong);
      row.appendChild(desigSpan);
      cardListEl.appendChild(row);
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
    fetchRetreatWithRetry(0)
      .then(function (retreat) {
        if (!retreat) return;
        applyContent('[data-retreat="title"]', retreat.title);
        applyContent('[data-retreat="theme"]', retreat.theme);
        applyContent('[data-retreat="verse"]', retreat.scripture_verse);
        applyContent('[data-retreat="date"]', retreat.date);
        applyContent('[data-retreat="venue"]', retreat.venue);
        if (retreat.invited_by) {
          renderInvitedBy(retreat.invited_by);
        }
        if (retreat.organising_church) {
          if (retreat.organising_church.church_name) {
            applyContent('[data-church="organising_church_name"]', retreat.organising_church.church_name);
          }
          if (Array.isArray(retreat.organising_church.organised_by) && retreat.organising_church.organised_by.length) {
            applyContent('[data-retreat="organisers_short"]', retreat.organising_church.organised_by.join(', '));
          }
        }
      })
      .catch(function (err) {
        console.warn('Could not load data/retreat.json:', err);
      });
  });
})();
