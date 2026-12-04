import { bundledMedia, localMedia, mediaCategories } from './media-catalog.js';
import { libraryView, playerIcon, playerView } from './media-views.js';

const seekSeconds = 10;

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function updateButton(button, title, glyph) {
  const label = button.querySelector('[data-player-label]');
  if (label.textContent === title) return;
  button.querySelector('.icon').outerHTML = playerIcon(glyph);
  label.textContent = title;
}

export function createMedia({ store, notify, focus }) {
  const items = new Map(bundledMedia.map((item) => [item.id, item]));
  const imports = new Map([['main', new Map()], ['guest', new Map()], ['kids', new Map()]]);
  let player;

  function currentImports() {
    return imports.get(store.get().profile);
  }

  function availableItems() {
    return [...items.values(), ...currentImports().values()];
  }

  function getItem(id) {
    return items.get(id) ?? currentImports().get(id);
  }

  function renderLibrary(category = 'movies') {
    const { recentMedia, favorites } = store.get().activity;
    if (!mediaCategories.some((item) => item.id === category)) category = 'movies';
    const list = {
      recent: () => recentMedia.map(getItem).filter(Boolean),
      favorites: () => favorites.map(getItem).filter(Boolean),
    }[category]?.() ?? availableItems().filter((item) => item.category === category);
    return libraryView(category, list, favorites);
  }

  function renderPlayer(id) {
    return playerView(getItem(id), store.get());
  }

  function importFiles(files) {
    const added = [...files].map(localMedia).filter(Boolean);
    const collection = currentImports();
    for (const item of added) collection.set(item.id, item);
    return added;
  }

  function clearImports(profile) {
    for (const [owner, collection] of imports) {
      if (profile && owner !== profile) continue;
      for (const item of collection.values()) URL.revokeObjectURL(item.source);
      collection.clear();
    }
  }

  function searchItems() {
    return availableItems().map((item) => ({ ...item, kind: 'media-play' }));
  }

  function getContinue() {
    const { recentMedia, playback } = store.get().activity;
    return recentMedia.flatMap((id) => {
      const item = getItem(id);
      const record = playback[id];
      if (!item || !record) return [];
      const { currentTime, duration } = record;
      if (currentTime < 1 || duration - currentTime <= 1) return [];
      return [{ ...item, meta: `${formatTime(duration - currentTime)} left`, progress: 100 * currentTime / duration }];
    }).slice(0, 4);
  }

  function recordRecent(id) {
    const { activity } = store.get();
    if (activity.recentMedia[0] === id) return;
    store.updateActivity({ recentMedia: [id, ...activity.recentMedia.filter((item) => item !== id)].slice(0, 20) });
  }

  function savePlayback(session, force = false) {
    const { media, item, tracking } = session;
    const { activity, profile } = store.get();
    if (!tracking || profile !== session.profile || !Number.isFinite(media.duration)) return;

    const currentTime = Math.round(media.currentTime * 10) / 10;
    const existing = activity.playback[item.id];
    if (existing && Math.abs(currentTime - existing.currentTime) < (force ? 0.1 : 5)) return;
    store.updateActivity({
      playback: { ...activity.playback, [item.id]: { currentTime, duration: media.duration } },
    });
  }

  function updateTimeline(session) {
    const { media, progress, duration, position } = session;
    position.textContent = formatTime(media.currentTime);
    if (!Number.isFinite(media.duration)) return;
    progress.max = String(Math.floor(media.duration));
    progress.value = String(Math.floor(media.currentTime));
    progress.setAttribute('aria-valuetext', `${formatTime(media.currentTime)} of ${formatTime(media.duration)}`);
    duration.textContent = formatTime(media.duration);
  }

  function seekTo(session, seconds) {
    const { media } = session;
    if (!Number.isFinite(media.duration)) return;
    session.tracking = true;
    media.currentTime = Math.max(0, Math.min(seconds, media.duration));
    updateTimeline(session);
  }

  function setUnavailable(session) {
    const { root, media, error, play, progress } = session;
    error.textContent = 'This file could not be opened. Choose a format supported by your browser.';
    error.hidden = false;
    if (!media) return;

    const unavailable = [play, progress, ...root.querySelectorAll('[data-action="player-seek"]')];
    if (unavailable.includes(document.activeElement)) {
      focus(root.querySelector('[data-action="media-back"]'));
    }
    for (const control of unavailable) control.disabled = true;
  }

  async function prepareSource(session) {
    const { item, media, events } = session;
    if (item.id.startsWith('local-')) {
      media.src = item.source;
      return true;
    }

    // Buffer the small bundled samples so seeking works on basic preview servers.
    try {
      const response = await fetch(item.source, { signal: events.signal });
      if (!response.ok) throw new Error('Media request failed');
      const blob = await response.blob();
      if (events.signal.aborted) return false;
      session.objectURL = URL.createObjectURL(blob);
      media.src = session.objectURL;
      return true;
    } catch {
      if (player === session && !events.signal.aborted) setUnavailable(session);
      return false;
    }
  }

  async function play() {
    const session = player;
    if (!session?.media || session.playRequest) return;
    const request = Symbol();
    session.playRequest = request;
    try {
      if (await session.ready && player === session && session.playRequest === request) await session.media.play();
    } catch {
      if (player === session && session.media.error) setUnavailable(session);
    } finally {
      if (session.playRequest === request) session.playRequest = null;
    }
  }

  function syncSettings() {
    if (!player?.media) return;
    const { volume, muted } = store.get().settings;
    player.media.volume = volume / 100;
    player.media.muted = muted;
    player.volume.value = String(volume);
    player.volume.setAttribute('aria-valuetext', `${volume} percent`);
    player.volumeValue.textContent = `${volume}%`;
    player.mute.setAttribute('aria-pressed', String(muted));
    updateButton(player.mute, muted ? 'Unmute' : 'Mute', muted ? 'mute' : 'audio');
  }

  function setExpanded(session, expanded) {
    session.expanded = expanded;
    document.documentElement.classList.toggle('media-expanded', expanded);
    session.fullscreen.setAttribute('aria-pressed', String(expanded));
    updateButton(session.fullscreen, expanded ? 'Exit full screen' : 'Full screen', expanded ? 'shrink' : 'fullscreen');
    window.scrollTo(0, 0);
  }

  function exitFullscreen() {
    if (!player?.expanded) return false;
    const native = player.nativeFullscreen;
    player.nativeFullscreen = false;
    setExpanded(player, false);
    if (native && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    return true;
  }

  async function toggleFullscreen(session) {
    if (exitFullscreen() || session.openingFullscreen) return;
    session.openingFullscreen = true;
    try {
      await document.documentElement.requestFullscreen();
      if (player !== session) {
        if (document.fullscreenElement) await document.exitFullscreen();
        return;
      }
      session.nativeFullscreen = true;
      setExpanded(session, true);
    } catch {
      if (player !== session) return;
      setExpanded(session, true);
      notify('Expanded player', { detail: 'Full screen is unavailable in this preview window.', icon: 'display', key: 'fullscreen' });
    } finally {
      session.openingFullscreen = false;
    }
  }

  function mountPlayer(view, id) {
    unmountPlayer();
    const item = getItem(id);
    const root = view.querySelector('.media-player');
    if (!item || !root) return;
    const media = root.querySelector('[data-media-element]');
    const events = new AbortController();
    const select = (selector) => root.querySelector(selector);
    const session = {
      item, root, media, events,
      profile: store.get().profile,
      error: select('[data-player-error]'),
      play: select('[data-action="player-toggle"]'),
      progress: select('[data-action="player-progress"]'),
      volume: select('[data-action="player-volume"]'),
      volumeValue: select('[data-player-volume]'),
      mute: select('[data-action="player-mute"]'),
      fullscreen: select('[data-action="player-fullscreen"]'),
      duration: select('[data-playback-duration]'),
      position: select('[data-playback-position]'),
    };
    player = session;
    const on = (target, type, listener) => target.addEventListener(type, listener, { signal: events.signal });
    on(root, 'click', (event) => {
      const target = event.target.closest('[data-action]');
      switch (target?.dataset.action) {
        case 'player-toggle':
          if (session.playRequest || !media.paused) pause();
          else void play();
          break;
        case 'player-seek':
          seekTo(session, media.currentTime + (target.dataset.id === 'forward' ? seekSeconds : -seekSeconds));
          break;
        case 'player-mute':
          store.updateSettings({ muted: !store.get().settings.muted });
          syncSettings();
          break;
        case 'player-fullscreen':
          void toggleFullscreen(session);
          break;
      }
    });
    on(document, 'fullscreenchange', () => {
      if (session.nativeFullscreen && !document.fullscreenElement) {
        session.nativeFullscreen = false;
        setExpanded(session, false);
      }
    });

    recordRecent(item.id);
    if (!media) {
      const photo = select('[data-media-photo]');
      on(photo, 'error', () => setUnavailable(session));
      if (photo.complete && !photo.naturalWidth) setUnavailable(session);
      return;
    }

    const restoreProgress = () => {
      const saved = store.get().activity.playback[id];
      if (saved && saved.currentTime > 0 && saved.currentTime < media.duration - 1) {
        media.currentTime = saved.currentTime;
      }
      updateTimeline(session);
    };

    on(media, 'loadedmetadata', restoreProgress);
    on(media, 'durationchange', () => updateTimeline(session));
    on(media, 'timeupdate', () => {
      updateTimeline(session);
      savePlayback(session);
    });
    on(media, 'seeked', () => savePlayback(session, true));
    on(media, 'play', () => {
      session.tracking = true;
      updateButton(session.play, 'Pause', 'pause');
    });
    on(media, 'pause', () => {
      updateButton(session.play, 'Play', 'play');
      savePlayback(session, true);
    });
    on(media, 'ended', () => {
      updateButton(session.play, 'Play', 'play');
      savePlayback(session, true);
    });
    on(media, 'error', () => setUnavailable(session));
    on(window, 'pagehide', () => savePlayback(session, true));
    on(session.progress, 'input', () => seekTo(session, session.progress.valueAsNumber));
    on(session.volume, 'input', () => {
      store.updateSettings({ volume: session.volume.valueAsNumber });
      syncSettings();
    });

    if (media.readyState >= 1) restoreProgress();
    if (media.error) setUnavailable(session);
    syncSettings();
    session.ready = prepareSource(session);
  }

  function pause() {
    if (!player?.media) return;
    player.playRequest = null;
    player.media.pause();
  }

  // Remote media keys while the player is open. Returns true when the key did something.
  function remote(action) {
    const session = player;
    if (!session?.media || session.media.error) return false;
    switch (action) {
      case 'playPause':
        if (session.playRequest || !session.media.paused) pause();
        else void play();
        return true;
      case 'play':
        void play();
        return true;
      case 'pause':
        pause();
        return true;
      case 'fastForward':
      case 'rewind':
        seekTo(session, session.media.currentTime + (action === 'fastForward' ? seekSeconds : -seekSeconds));
        return true;
      default:
        return false;
    }
  }

  function unmountPlayer() {
    if (!player) return;
    if (player.media) savePlayback(player, true);
    exitFullscreen();
    player.events.abort();
    pause();
    if (player.objectURL) URL.revokeObjectURL(player.objectURL);
    player = null;
  }

  return {
    renderLibrary, renderPlayer, mountPlayer, unmountPlayer, syncSettings, play, pause, exitFullscreen, remote,
    importFiles, clearImports, getItem, getContinue, searchItems,
  };
}
