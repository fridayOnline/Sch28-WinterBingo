// One shared calendar for the homepage and every group card. Boundaries are JST.
(function (global) {
  'use strict';
  const xmasEnd = Date.parse('2026-12-26T00:00:00+09:00');
  const nenmatsuEnd = Date.parse('2027-01-01T00:00:00+09:00');

  function calendarMode(now = Date.now()) {
    return now >= nenmatsuEnd ? 2 : now >= xmasEnd ? 1 : 0;
  }

  function resolve(search = '', now = Date.now()) {
    const preview = global.WinterBingoLive?.state()?.testSeason;
    if ([0, 1, 2].includes(preview)) return {mode: preview, archive: null};
    const params = new URLSearchParams(search);
    // Prefer the latest requested season that has actually ended.
    if (now >= nenmatsuEnd && params.get('nenmatsu') === 'true') {
      return { mode: 1, archive: 'nenmatsu' };
    }
    if (now >= xmasEnd && params.get('xmas') === 'true') {
      return { mode: 0, archive: 'xmas' };
    }
    return { mode: calendarMode(now), archive: null };
  }

  function url(path, args = {}, selection = resolve(global.location.search)) {
    const target = new URL(path, global.location.origin);
    Object.entries(args).forEach(([key, value]) => target.searchParams.set(key, value));
    if (selection.archive) target.searchParams.set(selection.archive, 'true');
    return target.pathname + target.search + target.hash;
  }

  // Switch on the exact boundary, also recheck after sleep, tab resume and back/forward.
  function watch(onChange) {
    let timer, last;
    function sync() {
      clearTimeout(timer);
      const now = Date.now();
      const next = resolve(global.location.search, now);
      if (!last || last.mode !== next.mode || last.archive !== next.archive) {
        last = next;
        onChange(next);
      }
      const boundary = [xmasEnd, nenmatsuEnd].find(t => t > now);
      if (boundary !== undefined) timer = setTimeout(sync, Math.min(2147483647, boundary - now));
    }
    sync();
    ['pageshow', 'focus', 'popstate', 'winter-bingo-sync'].forEach(event => global.addEventListener(event, sync));
    global.document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      ['pageshow', 'focus', 'popstate', 'winter-bingo-sync'].forEach(event => global.removeEventListener(event, sync));
      global.document.removeEventListener('visibilitychange', sync);
    };
  }

  // Share the same seasonal icon across tabs, including live staging previews.
  watch(selection => {
    let icon = global.document.querySelector('link[rel="icon"]');
    if (!icon) {
      icon = global.document.createElement('link');
      icon.rel = 'icon';
      icon.type = 'image/png';
      global.document.head.append(icon);
    }
    icon.href = '/icons/' + ['gift', 'snowman', 'kadomatsu'][selection.mode] + '.png';
  });

  global.WinterBingoSeason = Object.freeze({ calendarMode, resolve, url, watch });
})(window);
