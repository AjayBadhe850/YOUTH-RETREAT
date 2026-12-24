/**
 * CSI Wesley Church Palliwada
 * Christmas Celebration 2026 — Swipeable Songs Directory
 * Renders all 18 songs from data/songs.json with quick-tap numbers, copy, and inline expand
 */

(function () {
  'use strict';

  var allSongs = [];
  var activeSongs = [];
  var currentSongIndex = 0;
  var currentFontPx = 16;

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
    if (window.__WCP_MAINTENANCE__) return;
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

        activeSongs = allSongs.slice();
        initSongToolbar(previewContainer);
        renderHomeSwipeSongs(previewContainer, activeSongs);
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

  var currentSwipeToIndex = null;
  var lastFsTrigger = null;

  function applyLyricsFontSize(px) {
    currentFontPx = Math.max(13, Math.min(30, px));
    document.documentElement.style.setProperty('--song-lyrics-size', currentFontPx + 'px');
  }

  function updateSearchMeta(query, count, total, onClear) {
    var metaEl = document.getElementById('song-search-meta');
    if (!metaEl) return;
    metaEl.innerHTML = '';
    if (!query) return;
    var text = document.createElement('span');
    text.textContent = count === 1
      ? 'Showing 1 of ' + total + ' songs'
      : 'Showing ' + count + ' of ' + total + ' songs';
    metaEl.appendChild(text);

    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'song-search-clear-btn';
    clearBtn.textContent = 'Clear';
    clearBtn.addEventListener('click', onClear);
    metaEl.appendChild(clearBtn);
  }

  function openFullscreenSong(index, triggerEl) {
    var modal = document.getElementById('lyrics-fullscreen-modal');
    if (!modal || !activeSongs.length) return;
    if (triggerEl) lastFsTrigger = triggerEl;
    if (index < 0) index = 0;
    if (index >= activeSongs.length) index = activeSongs.length - 1;
    currentSongIndex = index;

    var song = activeSongs[currentSongIndex];
    var titleEl = document.getElementById('lyrics-fs-title');
    var bodyEl = document.getElementById('lyrics-fs-body');
    var prevBtn = document.getElementById('lyrics-fs-prev');
    var nextBtn = document.getElementById('lyrics-fs-next');
    var closeBtn = document.getElementById('lyrics-fs-close');

    if (titleEl) titleEl.textContent = '#' + (song.number || song.id) + ' — ' + (song.title || '');
    if (bodyEl) {
      bodyEl.textContent = String(song.lyrics || '').trim().replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n');
      bodyEl.scrollTop = 0;
    }
    if (prevBtn) prevBtn.disabled = currentSongIndex <= 0;
    if (nextBtn) nextBtn.disabled = currentSongIndex >= activeSongs.length - 1;

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('pv-modal-open');
    document.body.classList.add('pv-modal-open');
    if (closeBtn && triggerEl) setTimeout(function () { closeBtn.focus({ preventScroll: true }); }, 60);
  }

  function closeFullscreenSong() {
    var modal = document.getElementById('lyrics-fullscreen-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('pv-modal-open');
    document.body.classList.remove('pv-modal-open');
    if (lastFsTrigger && typeof lastFsTrigger.focus === 'function') {
      lastFsTrigger.focus({ preventScroll: true });
    }
  }

  function initSongToolbar(previewContainer) {
    var searchInput = document.getElementById('song-search-input');
    var prevBtn = document.getElementById('song-prev-btn');
    var nextBtn = document.getElementById('song-next-btn');
    var fontDecBtn = document.getElementById('song-font-dec');
    var fontIncBtn = document.getElementById('song-font-inc');
    var fullscreenBtn = document.getElementById('song-fullscreen-btn');

    var fsModal = document.getElementById('lyrics-fullscreen-modal');
    var fsClose = document.getElementById('lyrics-fs-close');
    var fsPrev = document.getElementById('lyrics-fs-prev');
    var fsNext = document.getElementById('lyrics-fs-next');
    var fsDec = document.getElementById('lyrics-fs-dec');
    var fsInc = document.getElementById('lyrics-fs-inc');
    var fsCopy = document.getElementById('lyrics-fs-copy');

    applyLyricsFontSize(currentFontPx);

    function clearSearch() {
      if (searchInput) searchInput.value = '';
      activeSongs = allSongs.slice();
      currentSongIndex = 0;
      updateSearchMeta('', activeSongs.length, allSongs.length, clearSearch);
      renderHomeSwipeSongs(previewContainer, activeSongs, clearSearch);
      if (searchInput) searchInput.focus();
    }

    if (searchInput) {
      searchInput.addEventListener('input', function () {
        var q = String(this.value || '').trim().toLowerCase();
        activeSongs = !q ? allSongs.slice() : allSongs.filter(function (s) {
          var hay = ((s.number || '') + ' ' + (s.id || '') + ' ' + (s.title || '') + ' ' + (s.alternateTitle || '') + ' ' + (s.lyrics || '')).toLowerCase();
          return hay.indexOf(q) !== -1;
        });
        currentSongIndex = 0;
        updateSearchMeta(q, activeSongs.length, allSongs.length, clearSearch);
        renderHomeSwipeSongs(previewContainer, activeSongs, clearSearch);
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        if (currentSwipeToIndex) currentSwipeToIndex(currentSongIndex - 1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        if (currentSwipeToIndex) currentSwipeToIndex(currentSongIndex + 1);
      });
    }
    if (fontDecBtn) fontDecBtn.addEventListener('click', function () { applyLyricsFontSize(currentFontPx - 2); });
    if (fontIncBtn) fontIncBtn.addEventListener('click', function () { applyLyricsFontSize(currentFontPx + 2); });
    if (fullscreenBtn) fullscreenBtn.addEventListener('click', function () { openFullscreenSong(currentSongIndex, this); });

    if (fsClose) fsClose.addEventListener('click', closeFullscreenSong);
    if (fsPrev) fsPrev.addEventListener('click', function () { openFullscreenSong(currentSongIndex - 1); });
    if (fsNext) fsNext.addEventListener('click', function () { openFullscreenSong(currentSongIndex + 1); });
    if (fsDec) fsDec.addEventListener('click', function () { applyLyricsFontSize(currentFontPx - 2); });
    if (fsInc) fsInc.addEventListener('click', function () { applyLyricsFontSize(currentFontPx + 2); });
    if (fsCopy) {
      fsCopy.addEventListener('click', function () {
        var bodyEl = document.getElementById('lyrics-fs-body');
        if (!bodyEl) return;
        var textToCopy = bodyEl.textContent.trim();
        var origHtml = fsCopy.innerHTML;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy).then(function () {
            fsCopy.innerHTML = '<i class="bi bi-check2 text-warning"></i>';
            setTimeout(function () { fsCopy.innerHTML = origHtml; }, 1600);
          }).catch(function () {});
        }
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && fsModal && fsModal.classList.contains('is-open')) {
        closeFullscreenSong();
      }
    });
  }

  function updateToolbarDisabledState(hasResults) {
    var ids = ['song-prev-btn', 'song-next-btn', 'song-font-dec', 'song-font-inc', 'song-fullscreen-btn'];
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.disabled = !hasResults;
    });
  }

  function renderHomeSwipeSongs(container, items, onClearSearch) {
    var numbersNav = document.getElementById('song-numbers-nav');
    container.innerHTML = '';

    if (!items.length) {
      updateToolbarDisabledState(false);
      if (numbersNav) {
        numbersNav.innerHTML = '';
        numbersNav.classList.add('d-none');
      }
      container.innerHTML =
        '<div class="wcp-card text-center py-4 px-3 mx-auto" style="max-width:480px;">' +
          '<i class="bi bi-music-note-list fs-3 text-muted d-block mb-2" aria-hidden="true"></i>' +
          '<p class="mb-3 text-dark fw-semibold">No songs match your search.</p>' +
          '<button type="button" class="btn btn-sm btn-wcp-primary rounded-pill px-4" id="song-empty-clear-btn" aria-label="Clear search and show all songs">Show All Songs</button>' +
        '</div>';
      var emptyClear = document.getElementById('song-empty-clear-btn');
      if (emptyClear && typeof onClearSearch === 'function') {
        emptyClear.addEventListener('click', onClearSearch);
      }
      return;
    }

    updateToolbarDisabledState(true);
    if (numbersNav) numbersNav.classList.remove('d-none');

    var track = document.createElement('div');
    track.className = 'song-swipe-track';
    track.id = 'home-songs-track';

    items.forEach(function (song, index) {
      var slide = document.createElement('div');
      slide.className = 'song-swipe-slide';
      slide.id = 'home-song-' + song.id;
      slide.setAttribute('data-song-id', song.id);
      slide.setAttribute('data-song-index', String(index));
      slide.appendChild(buildSongCard(song, 'home-lyrics-' + song.id, index));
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
      currentSongIndex = index;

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

    currentSwipeToIndex = swipeToIndex;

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
          currentSongIndex = closestIdx;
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

  function buildSongCard(song, lyricsDomId, songIndex) {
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
        '<button type="button" class="btn-copy-lyrics flex-shrink-0" data-copy-id="' + escapeHTML(lyricsDomId) + '" title="Copy lyrics to clipboard" aria-label="Copy lyrics for ' + escapeHTML(song.title || ('song ' + (song.number || song.id))) + '">' +
          '<i class="bi bi-clipboard" aria-hidden="true"></i><span>Copy</span>' +
        '</button>' +
      '</div>' +
      '<h4 class="song-card-title">' + escapeHTML(song.title) + '</h4>' +
      alternateTitleHtml +
      '<div class="song-lyrics-container collapsed flex-grow-1" id="' + escapeHTML(lyricsDomId) + '">' +
        escapeHTML(formattedLyrics) +
      '</div>' +
      '<div class="song-card-footer d-flex flex-wrap gap-2 justify-content-center">' +
        '<button type="button" class="btn btn-sm btn-wcp-outline rounded-pill btn-toggle-lyrics" data-target-id="' + escapeHTML(lyricsDomId) + '" aria-label="Read full lyrics for ' + escapeHTML(song.title || ('song ' + (song.number || song.id))) + '">' +
          '<i class="bi bi-chevron-down me-1" aria-hidden="true"></i> Read Full Song' +
        '</button>' +
        '<button type="button" class="btn btn-sm btn-wcp-outline rounded-pill btn-open-fullscreen-song" data-song-idx="' + escapeHTML(String(songIndex || 0)) + '" aria-label="Open full-screen lyrics for ' + escapeHTML(song.title || ('song ' + (song.number || song.id))) + '">' +
          '<i class="bi bi-arrows-fullscreen me-1" aria-hidden="true"></i> Full Screen' +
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

    container.querySelectorAll('.btn-open-fullscreen-song').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-song-idx'), 10);
        if (!isNaN(idx)) openFullscreenSong(idx, this);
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
