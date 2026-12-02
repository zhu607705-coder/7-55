(function (root) {
  'use strict';
  // The player enters fullscreen once. Scenes own only the orientation lock.
  root.install755SceneOrientation = function () {
    const current = root.__GODOT_755_ORIENTATION__;
    if (current && !current.disposed) return current;
    const doc = root.document, page = doc.documentElement;
    const matches = query => !!root.matchMedia?.(query).matches;
    const element = () => doc.fullscreenElement || doc.webkitFullscreenElement || null;
    const standalone = () => root.navigator.standalone === true || matches('(display-mode: standalone)') ||
      (!element() && matches('(display-mode: fullscreen)'));
    const touch = () => matches('(pointer: coarse)') ||
      (!matches('(pointer: fine)') && root.navigator.maxTouchPoints > 0);
    const canRequest = () => typeof page.requestFullscreen === 'function' ? doc.fullscreenEnabled !== false :
      typeof page.webkitRequestFullscreen === 'function' && doc.webkitFullscreenEnabled !== false;
    const help = () => touch() ? '可用系统浏览器打开，将游戏添加到主屏幕后从图标进入。' : '浏览器未允许网页全屏，可用浏览器菜单中的全屏选项。';
    let disposed = false, wanted = false, portraitRequired = false, started = false;
    let requesting = false, requestedRoot = false, locking = false, locked = false;
    let prefixedErrorNotice = null;
    const shouldLock = () => !disposed && wanted && (touch() || matches('(any-pointer: coarse)')) && (element() === page || standalone());
    function unlock() {
      if (!locked) return;
      locked = false;
      try { root.screen.orientation.unlock(); } catch (_) { /* The system may already have released the lock. */ }
    }
    async function syncLock() {
      if (!shouldLock()) { unlock(); return; }
      if (locked || locking || !root.screen?.orientation?.lock) return;
      locking = true;
      try {
        await root.screen.orientation.lock('landscape');
        locked = true;
        if (!shouldLock()) unlock();
      } catch (_) { /* Godot still rotates the scene and its touch coordinates together. */ }
      finally { locking = false; }
    }
    // Match Godot's window-fit backing store, including toolbar resizes on older Safari.
    function sizeWindow() { page.style.setProperty('--game-window-height', root.innerHeight + 'px'); }
    sizeWindow();
    root.addEventListener('resize', sizeWindow);
    async function leave() {
      const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
      return exit?.call(doc);
    }
    function changed() {
      if (element() !== page) requestedRoot = false;
      prefixedErrorNotice = null;
      syncLock();
    }
    function prefixedError() {
      requestedRoot = false;
      if (prefixedErrorNotice) prefixedErrorNotice(help());
      prefixedErrorNotice = null;
    }
    async function enter(notify) {
      if (disposed || requesting || standalone() || element()) return;
      if (!canRequest()) { if (notify) notify(help()); return; }
      requesting = true; requestedRoot = true;
      try {
        // Invoke before the first await: WebKit and other engines need the original tap.
        if (page.requestFullscreen) await page.requestFullscreen({ navigationUI: 'hide' });
        else {
          // The prefixed call can return void; observe its error event for explicit retries.
          prefixedErrorNotice = notify;
          await page.webkitRequestFullscreen();
        }
        if (disposed && element() === page && root.__GODOT_755_ORIENTATION__ === api) await leave();
        else if (!disposed && element() === page) syncLock();
      } catch (_) {
        requestedRoot = false; prefixedErrorNotice = null;
        if (!disposed && notify) notify(help());
      } finally { requesting = false; }
    }
    const api = {
      get disposed() { return disposed; },
      entryMode() { return !touch() || standalone() || element() ? 'window' : canRequest() ? 'fullscreen' : 'home-screen'; },
      start(event) {
        if (disposed || started) return;
        started = true;
        if (touch() || event?.pointerType === 'touch') enter();
      },
      async toggleFullscreen(notify) {
        if (disposed || requesting) return;
        if (standalone()) { notify('当前已是独立或全屏窗口，可用系统或浏览器的返回操作离开。'); return; }
        if (element()) {
          try { await leave(); } catch (_) { notify('请用浏览器的退出全屏操作返回窗口。'); }
        } else await enter(notify);
      },
      update(value) {
        if (disposed) return;
        const next = !!value?.landscapePreferred;
        portraitRequired = !next && !!value?.portraitRequired;
        if (next !== wanted) { wanted = next; syncLock(); }
      },
      snapshot() { return { wanted, portraitRequired, visible: false, busy: requesting || locking,
        ownedFullscreen: requestedRoot && element() === page, ownedLock: locked }; },
      dispose() {
        if (disposed) return;
        disposed = true; unlock();
        root.removeEventListener('resize', sizeWindow);
        doc.removeEventListener('fullscreenchange', changed);
        doc.removeEventListener('webkitfullscreenchange', changed);
        doc.removeEventListener('webkitfullscreenerror', prefixedError);
        prefixedErrorNotice = null;
        if (requestedRoot && element() === page) Promise.resolve(leave()).catch(() => {});
      }
    };
    doc.addEventListener('fullscreenchange', changed);
    doc.addEventListener('webkitfullscreenchange', changed);
    doc.addEventListener('webkitfullscreenerror', prefixedError);
    root.__GODOT_755_ORIENTATION__ = api;
    return api;
  };
})(window);
