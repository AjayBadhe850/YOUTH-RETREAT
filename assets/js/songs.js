/**
 * CSI • Diocese of Karimnagar • Aler Group
 * Youth Christmas Celebration 2026 — Swipeable Songs Directory
 * Renders all 18 songs from data/songs.json with quick-tap numbers, copy, and inline expand
 */

(function () {
  'use strict';

  var allSongs = [];

  function fetchSongsWithRetry(attempt) {
    return fetch('data/songs.json')
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .catch(function (err) {
        if (attempt < 2) {
          return new Promise(function (resolve) {
            setTimeout(function () {
              resolve(fetchSongsWithRetry(attempt + 1));
            }, 450 * (attempt + 1));
          });
        }
        throw err;
      });
  }

  function loadSongs() {
    var previewContainer = document.getElementById('preview-songs-container');
    if (!previewContainer) return;

    fetchSongsWithRetry(0)
      .then(function (songs) {
        if (!Array.isArray(songs)) return;

        allSongs = songs.filter(function (s) {
          return s.is_published === true;
        }).sort(function (a, b) {
          return (a.display_order || 0) - (b.display_order || 0);
        });

        renderHomeSwipeSongs(previewContainer, allSongs);
      })
      .catch(function (err) {
        console.warn('Could not load data/songs.json:', err);
        previewContainer.innerHTML =
          '<div class="wcp-card text-center py-4 mx-auto" style="max-width: 520px;">' +
            '<p class="mb-2 text-dark">Could not load Christmas songs right now.</p>' +
            '<button type="button" class="btn btn-sm btn-wcp-outline rounded-pill" id="retry-songs-btn">Tap to Retry</button>' +
          '</div>';
        var retryBtn = document.getElementById('retry-songs-btn');
        if (retryBtn) retryBtn.addEventListener('click', loadSongs);
      });
  }

  document.addEventListener('DOMContentLoaded', loadSongs);

  function renderHomeSwipeSongs(container, items) {
    var numbersNav = document.getElementById('song-numbers-nav');
    container.innerHTML = '';

    var track = document.createElement('div');
    track.className = 'song-swipe-track';
    track.id = 'home-songs-track';

    items.forEach(function (song, index) {
      var slide = document.createElement('div');
      slide.className = 'song-swipe-slide';
      slide.id = 'home-song-' + song.id;
      slide.setAttribute('data-song-id', song.id);
      slide.setAttribute('data-song-index', String(index));
      slide.appendChild(buildSongCard(song, 'home-lyrics-' + song.id));
      track.appendChild(slide);
    });

    container.appendChild(track);
    attachDynamicHandlers(container);
    attachDragToSwipe(track);

    var isProgrammaticScroll = false;
    var scrollLockTimer = null;

    function swipeToIndex(index) {
      if (index < 0) index = 0;
      if (index >= items.length) index = items.length - 1;

      var song = items[index];
      var slide = track.querySelector('[data-song-id="' + song.id + '"]');
      if (!slide) return;

      if (numbersNav) setActiveNumberButton(numbersNav, song.id);

      isProgrammaticScroll = true;
      if (scrollLockTimer) clearTimeout(scrollLockTimer);
      scrollLockTimer = setTimeout(function () {
        isProgrammaticScroll = false;
      }, 800);

      var isMobile = window.innerWidth < 768;
      var targetLeft = isMobile
        ? slide.offsetLeft - Math.max(0, (track.clientWidth - slide.offsetWidth) / 2)
        : slide.offsetLeft - 2;

      var maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      if (targetLeft < 0) targetLeft = 0;
      if (targetLeft > maxScroll) targetLeft = maxScroll;

      track.scrollTo({ left: targetLeft, behavior: 'smooth' });

      var cardEl = slide.querySelector('.song-card');
      if (cardEl) triggerSpotlight(cardEl);
    }

    if (numbersNav) {
      renderNumberButtons(numbersNav, items, function (_song, idx) {
        swipeToIndex(idx);
      });
    }

    var scrollSyncTimer = null;
    track.addEventListener('scroll', function () {
      if (isProgrammaticScroll) return;
      if (scrollSyncTimer) clearTimeout(scrollSyncTimer);
      scrollSyncTimer = setTimeout(function () {
        var isMobile = window.innerWidth < 768;
        var refPoint = isMobile
          ? track.scrollLeft + track.clientWidth / 2
          : track.scrollLeft + 24;

        var slides = track.querySelectorAll('.song-swipe-slide');
        var closestIdx = 0;
        var minDist = Infinity;

        slides.forEach(function (slide, idx) {
          var slidePoint = isMobile
            ? slide.offsetLeft + slide.offsetWidth / 2
            : slide.offsetLeft;
          var dist = Math.abs(slidePoint - refPoint);
          if (dist < minDist) {
            minDist = dist;
            closestIdx = idx;
          }
        });

        if (numbersNav && items[closestIdx]) {
          setActiveNumberButton(numbersNav, items[closestIdx].id);
        }
      }, 90);
    }, { passive: true });

    if (numbersNav && items[0]) {
      setActiveNumberButton(numbersNav, items[0].id);
    }

    if (window.wcpTriggerScrollReveal) {
      setTimeout(window.wcpTriggerScrollReveal, 50);
    }
  }

  function buildSongCard(song, lyricsDomId) {
    var card = document.createElement('div');
    card.className = 'song-card h-100 d-flex flex-column shadow-sm';

    var numberBadge = '<span class="badge bg-warning-subtle text-dark border border-warning">#' + escapeHTML(song.number || song.id) + '</span>';
    var langBadge = '<span class="badge bg-secondary-subtle text-dark">' + escapeHTML(song.language || 'Song') + '</span>';

    var alternateTitleHtml = song.alternateTitle
      ? '<div class="song-card-alt"><i class="bi bi-music-note text-gold flex-shrink-0" aria-hidden="true"></i><span>' + escapeHTML(song.alternateTitle) + '</span></div>'
      : '';

    var formattedLyrics = String(song.lyrics || '').trim().replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n');

    card.innerHTML =
      '<div class="song-card-header">' +
        '<div class="song-card-badges">' + numberBadge + langBadge + '</div>' +
        '<button type="button" class="btn-copy-lyrics flex-shrink-0" data-copy-id="' + escapeHTML(lyricsDomId) + '" title="Copy lyrics to clipboard">' +
          '<i class="bi bi-clipboard" aria-hidden="true"></i><span>Copy</span>' +
        '</button>' +
      '</div>' +
      '<h4 class="song-card-title">' + escapeHTML(song.title) + '</h4>' +
      alternateTitleHtml +
      '<div class="song-lyrics-container collapsed flex-grow-1" id="' + escapeHTML(lyricsDomId) + '">' +
        escapeHTML(formattedLyrics) +
      '</div>' +
      '<div class="song-card-footer">' +
        '<button type="button" class="btn btn-sm btn-wcp-outline rounded-pill btn-toggle-lyrics" data-target-id="' + escapeHTML(lyricsDomId) + '">' +
          '<i class="bi bi-chevron-down me-1"></i> Read Full Song' +
        '</button>' +
      '</div>';

    return card;
  }

  function renderNumberButtons(navContainer, items, onSelect) {
    navContainer.innerHTML = '';
    items.forEach(function (song, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'song-num-btn' + (index === 0 ? ' active' : '');
      btn.setAttribute('data-song-id', song.id);
      btn.setAttribute('title', (song.number || song.id) + ' — ' + (song.title || ''));
      btn.textContent = song.number || song.id;

      btn.addEventListener('click', function () {
        onSelect(song, index);
      });

      navContainer.appendChild(btn);
    });
  }

  function setActiveNumberButton(navContainer, songId) {
    navContainer.querySelectorAll('.song-num-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-song-id') === String(songId));
    });
  }

  function triggerSpotlight(cardEl) {
    cardEl.classList.remove('song-card-highlight');
    void cardEl.offsetWidth;
    cardEl.classList.add('song-card-highlight');
  }

  function toggleLyricsBlock(lyricsEl, toggleBtn) {
    if (lyricsEl.classList.contains('collapsed')) {
      lyricsEl.classList.remove('collapsed');
      lyricsEl.classList.add('expanded');
      toggleBtn.innerHTML = '<i class="bi bi-chevron-up me-1"></i> Show Less';
      var cardEl = lyricsEl.closest('.song-card');
      if (cardEl && window.innerWidth < 992) {
        setTimeout(function () {
          var rect = cardEl.getBoundingClientRect();
          var navEl = document.querySelector('.wcp-navbar.xmas-bottom-nav');
          var navTop = navEl ? navEl.getBoundingClientRect().top : (window.innerHeight - 84);
          if (rect.bottom > navTop - 12) {
            window.scrollBy({ top: rect.bottom - navTop + 16, behavior: 'smooth' });
          }
        }, 60);
      }
    } else {
      lyricsEl.classList.remove('expanded');
      lyricsEl.classList.add('collapsed');
      toggleBtn.innerHTML = '<i class="bi bi-chevron-down me-1"></i> Read Full Song';
    }
  }

  function attachDragToSwipe(track) {
    var isDown = false;
    var hasDragged = false;
    var startX = 0;
    var startScrollLeft = 0;

    track.addEventListener('mousedown', function (e) {
      if (e.target.closest('button, a, .song-lyrics-container.expanded')) return;
      isDown = true;
      hasDragged = false;
      startX = e.pageX;
      startScrollLeft = track.scrollLeft;
    });

    window.addEventListener('mouseup', function () {
      isDown = false;
      setTimeout(function () { hasDragged = false; }, 0);
    });

    track.addEventListener('mouseleave', function () {
      isDown = false;
    });

    track.addEventListener('mousemove', function (e) {
      if (!isDown) return;
      var delta = e.pageX - startX;
      if (Math.abs(delta) > 6) {
        hasDragged = true;
        e.preventDefault();
        track.scrollLeft = startScrollLeft - delta * 1.25;
      }
    });

    track.addEventListener('click', function (e) {
      if (hasDragged) {
        e.preventDefault();
        e.stopPropagation();
        hasDragged = false;
      }
    }, true);
  }

  function attachDynamicHandlers(container) {
    container.querySelectorAll('.btn-toggle-lyrics').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var lyricsEl = document.getElementById(this.getAttribute('data-target-id'));
        if (lyricsEl) toggleLyricsBlock(lyricsEl, this);
      });
    });

    container.querySelectorAll('.btn-copy-lyrics').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var lyricsEl = document.getElementById(this.getAttribute('data-copy-id'));
        if (!lyricsEl) return;

        var textToCopy = lyricsEl.textContent.trim();
        var originalHTML = this.innerHTML;
        var buttonEl = this;

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy).then(function () {
            buttonEl.innerHTML = '<i class="bi bi-check2 text-success" aria-hidden="true"></i><span>Copied!</span>';
            setTimeout(function () { buttonEl.innerHTML = originalHTML; }, 2000);
          }).catch(function () {
            fallbackCopy(textToCopy, buttonEl, originalHTML);
          });
        } else {
          fallbackCopy(textToCopy, buttonEl, originalHTML);
        }
      });
    });
  }

  function fallbackCopy(text, btn, originalHTML) {
    var textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.setAttribute('readonly', '');
    textArea.style.position = 'fixed';
    textArea.style.top = '0';
    textArea.style.left = '0';
    textArea.style.width = '2em';
    textArea.style.height = '2em';
    textArea.style.padding = '0';
    textArea.style.border = 'none';
    textArea.style.outline = 'none';
    textArea.style.boxShadow = 'none';
    textArea.style.background = 'transparent';
    textArea.style.opacity = '0';
    textArea.style.fontSize = '16px';
    document.body.appendChild(textArea);
    textArea.focus({ preventScroll: true });
    textArea.select();
    try {
      textArea.setSelectionRange(0, textArea.value.length);
    } catch (_err) {}
    try {
      var copied = document.execCommand('copy');
      if (copied) {
        btn.innerHTML = '<i class="bi bi-check2 text-success" aria-hidden="true"></i><span>Copied!</span>';
        setTimeout(function () { btn.innerHTML = originalHTML; }, 2000);
      }
    } catch (err) {
      console.warn('Fallback copy failed', err);
    }
    document.body.removeChild(textArea);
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
