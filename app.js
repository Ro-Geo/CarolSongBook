const songs = window.CAROL_SONGS;
const languageKeys = ["en", "ml", "ms"];
const availableLanguages = languageKeys.filter((key) => songs.every((song) => song.titles[key] && song.lyrics[key]));
const categories = [...new Set(songs.map((song) => song.category))].sort();
const appShell = document.querySelector("#app-shell");
const mainContent = document.querySelector("#main-content");
const searchState = { query: "", category: "all" };

let language = availableLanguages[0] || "ms";
let activeSongId = null;
let lyricScale = 1;

try {
  const savedLanguage = localStorage.getItem("carol-language");
  if (availableLanguages.includes(savedLanguage)) language = savedLanguage;
  appShell.classList.toggle("is-night", localStorage.getItem("carol-night") === "true");
  lyricScale = Number(localStorage.getItem("carol-lyric-scale")) || 1;
} catch {
  // Preferences remain usable for this visit when storage is unavailable.
}

lyricScale = Math.min(1.4, Math.max(0.9, lyricScale));
appShell.style.setProperty("--lyric-scale", lyricScale);

function normalizeText(value) {
  return value.normalize("NFC").toLocaleLowerCase().trim();
}

function songMatches(song, query) {
  const searchText = normalizeText(`${song.id} ${song.category} ${Object.values(song.titles).join(" ")}`);
  return searchText.includes(query);
}

function renderSongList() {
  const query = normalizeText(searchState.query);
  const visibleSongs = songs.filter((song) =>
    (!query || songMatches(song, query)) &&
    (searchState.category === "all" || song.category === searchState.category)
  );
  const categoryPills = [
    `<button class="category-pill${searchState.category === "all" ? " is-active" : ""}" type="button" data-category="all" aria-pressed="${searchState.category === "all"}"><span>All</span><span class="category-count">${songs.length}</span></button>`,
    ...categories.map((category) => {
      const count = songs.filter((song) => song.category === category).length;
      const selected = searchState.category === category;
      return `<button class="category-pill${selected ? " is-active" : ""}" type="button" data-category="${escapeHtml(category)}" aria-pressed="${selected}"><span>${escapeHtml(formatCategory(category))}</span><span class="category-count">${count}</span></button>`;
    }),
  ].join("");

  const rows = visibleSongs.map((song) => {
    const otherLanguage = availableLanguages.find((key) => key !== language);
    const subtitle = otherLanguage ? `<span class="song-row-subtitle" lang="${otherLanguage === "ms" ? "ml" : "en"}">${escapeHtml(song.titles[otherLanguage])}</span>` : "";
    return `<button class="song-row" type="button" data-song-id="${song.id}" aria-label="Open song ${song.id}, ${escapeHtml(song.titles[language])}">
      <span class="song-number" aria-hidden="true">${song.id}</span>
      <span class="song-row-copy">
        <span class="song-row-title" lang="${language === "ms" ? "ml" : "en"}">${escapeHtml(song.titles[language])}</span>
        <span class="song-row-meta"><span class="category-tag"><span class="category-dot" aria-hidden="true"></span>${escapeHtml(formatCategory(song.category))}</span>${subtitle ? `<span class="meta-separator" aria-hidden="true">·</span>${subtitle}` : ""}</span>
      </span>
      <span class="song-chevron" aria-hidden="true">›</span>
    </button>`;
  }).join("");

  mainContent.innerHTML = `<section class="home-view" aria-labelledby="home-title">
    <div class="home-heading">
      <div>
        <p class="eyebrow">TONIGHT'S COLLECTION</p>
        <h1 class="home-title" id="home-title">Carol songs</h1>
      </div>
      <p class="song-count" aria-live="polite">${visibleSongs.length} ${visibleSongs.length === 1 ? "song" : "songs"}${query || searchState.category !== "all" ? " found" : " in this collection"}</p>
    </div>
    <label class="search-wrap">
      <span class="search-symbol" aria-hidden="true">⌕</span>
      <input id="song-search" type="search" inputmode="search" autocomplete="off" placeholder="Find by number, title or category" value="${escapeHtml(searchState.query)}" aria-label="Find a song by number, title or category">
      <button class="clear-search${searchState.query ? " is-visible" : ""}" type="button" aria-label="Clear search">×</button>
    </label>
    <div class="category-pills" role="group" aria-label="Filter songs by category">${categoryPills}</div>
    <div class="song-list" aria-label="Songs">${rows || `<p class="empty-state">No songs match that search.</p>`}</div>
  </section>`;

  mainContent.querySelector("#song-search").addEventListener("input", (event) => {
    searchState.query = event.target.value;
    const caret = event.target.selectionStart;
    renderSongList();
    const input = mainContent.querySelector("#song-search");
    input.focus();
    input.setSelectionRange(caret, caret);
  });
  mainContent.querySelector(".clear-search").addEventListener("click", () => {
    searchState.query = "";
    renderSongList();
    mainContent.querySelector("#song-search").focus();
  });
  mainContent.querySelectorAll(".category-pill").forEach((button) => {
    button.addEventListener("click", () => {
      searchState.category = button.dataset.category;
      renderSongList();
    });
  });
  mainContent.querySelectorAll("[data-song-id]").forEach((button) => {
    button.addEventListener("click", () => openSong(Number(button.dataset.songId)));
  });
}

function formatCategory(category) {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

function getYouTubeEmbedUrl(value) {
  if (!value) return null;

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const allowedHosts = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"];
  const videoId = url.pathname.match(/^\/embed\/([\w-]{11})\/?$/)?.[1];
  if (url.protocol !== "https:" || !allowedHosts.includes(url.hostname) || !videoId) return null;

  url.searchParams.set("controls", "1");
  return url.href;
}

function renderSong(songId) {
  const songIndex = songs.findIndex((song) => song.id === songId);
  const song = songs[songIndex];
  if (!song) {
    activeSongId = null;
    renderSongList();
    return;
  }

  const lyrics = song.lyrics[language].map((block) => `<section class="lyric-block">
    ${block.label ? `<h2 class="lyric-label">${escapeHtml(block.label)}</h2>` : ""}
    ${block.lines.map((line) => `<p class="lyric-line" lang="${language === "ms" ? "ml" : "en"}">${escapeHtml(line)}</p>`).join("")}
  </section>`).join("");
  const embedUrl = getYouTubeEmbedUrl(song.youtubeUrl);
  const player = embedUrl ? `<section class="youtube-player" aria-label="Listen to this song">
    <h2>Listen to this song</h2>
    <div class="video-frame"><iframe src="${escapeHtml(embedUrl)}" title="YouTube video for ${escapeHtml(song.titles[language])}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>
  </section>` : "";
  const embedNotice = embedUrl && location.protocol === "file:"
    ? `<p class="media-help" role="note">YouTube playback requires opening this app from localhost or a website, not directly from a file.</p>`
    : !embedUrl && song.youtubeUrl
      ? `<p class="media-help" role="note">Add a valid YouTube embed URL, such as <code>https://www.youtube.com/embed/VIDEO_ID</code>.</p>`
      : "";

  mainContent.innerHTML = `<article class="reader-view" aria-labelledby="reader-title">
    <div class="reader-topline">
      <button class="back-button" type="button"><span class="back-arrow" aria-hidden="true">‹</span>All songs</button>
      <span class="reader-index">${songIndex + 1} / ${songs.length}</span>
    </div>
    <header class="song-intro">
      <p class="eyebrow">SONG ${song.id}</p>
      <h1 class="reader-title" id="reader-title" lang="${language === "ms" ? "ml" : "en"}">${escapeHtml(song.titles[language])}</h1>
      <p class="reader-category"><span class="category-tag"><span class="category-dot" aria-hidden="true"></span>${escapeHtml(formatCategory(song.category))}</span></p>
    </header>
    ${player}
    ${embedNotice}
    <section class="song-page" aria-label="Song lyrics">
      <div class="song-lyrics">
      ${lyrics}
      </div>
      <span class="page-number" aria-hidden="true">${song.id}</span>
    </section>
    <nav class="reader-navigation" aria-label="Song navigation">
      <button class="page-nav previous-song" type="button" ${songIndex === 0 ? "disabled" : ""}><span class="page-nav-arrow" aria-hidden="true">‹</span><span class="page-nav-label">Previous</span></button>
      <button class="page-nav next-song" type="button" ${songIndex === songs.length - 1 ? "disabled" : ""}><span class="page-nav-label">Next</span><span class="page-nav-arrow" aria-hidden="true">›</span></button>
    </nav>
  </article>`;

  mainContent.querySelector(".back-button").addEventListener("click", closeSong);
  mainContent.querySelector(".previous-song").addEventListener("click", () => moveSong(-1));
  mainContent.querySelector(".next-song").addEventListener("click", () => moveSong(1));
  mainContent.querySelector(".song-page").addEventListener("touchstart", rememberTouchStart, { passive: true });
  mainContent.querySelector(".song-page").addEventListener("touchend", handleTouchEnd, { passive: true });
}

function render() {
  appShell.classList.toggle("reader-active", activeSongId !== null);
  if (activeSongId === null) renderSongList();
  else renderSong(activeSongId);
}

function openSong(songId) {
  activeSongId = songId;
  history.pushState({ songId }, "", `#song-${songId}`);
  render();
  mainContent.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function closeSong() {
  if (history.state?.songId) {
    history.back();
    return;
  }
  activeSongId = null;
  history.replaceState(null, "", `${location.pathname}${location.search}`);
  render();
}

function moveSong(direction) {
  const currentIndex = songs.findIndex((song) => song.id === activeSongId);
  const nextSong = songs[currentIndex + direction];
  if (!nextSong) return;
  activeSongId = nextSong.id;
  history.replaceState({ songId: nextSong.id }, "", `#song-${nextSong.id}`);
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]);
}

let touchStart = null;
function rememberTouchStart(event) {
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}

function handleTouchEnd(event) {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const deltaX = touch.clientX - touchStart.x;
  const deltaY = touch.clientY - touchStart.y;
  if (Math.abs(deltaX) > 65 && Math.abs(deltaY) < 70) moveSong(deltaX < 0 ? 1 : -1);
  touchStart = null;
}

function setLanguage(nextLanguage) {
  if (!availableLanguages.includes(nextLanguage)) return;
  language = nextLanguage;
  document.documentElement.lang = language === "ms" ? "ml" : "en";
  document.querySelectorAll(".language-tab").forEach((button) => {
    const available = availableLanguages.includes(button.dataset.language);
    button.hidden = !available;
    const selected = available && button.dataset.language === language;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  try { localStorage.setItem("carol-language", language); } catch { /* Optional preference. */ }
  render();
}

document.querySelectorAll(".language-tab").forEach((button) => {
  button.addEventListener("click", () => setLanguage(button.dataset.language));
});

document.querySelector("#night-toggle").addEventListener("click", (event) => {
  const isNight = appShell.classList.toggle("is-night");
  const button = event.currentTarget;
  button.setAttribute("aria-label", isNight ? "Turn off night mode" : "Turn on night mode");
  button.title = isNight ? "Turn off night mode" : "Turn on night mode";
  try { localStorage.setItem("carol-night", String(isNight)); } catch { /* Optional preference. */ }
});

function changeLyricScale(delta) {
  lyricScale = Math.min(1.4, Math.max(0.9, Math.round((lyricScale + delta) * 10) / 10));
  appShell.style.setProperty("--lyric-scale", lyricScale);
  try { localStorage.setItem("carol-lyric-scale", String(lyricScale)); } catch { /* Optional preference. */ }
}

document.querySelector("#font-down").addEventListener("click", () => changeLyricScale(-0.1));
document.querySelector("#font-up").addEventListener("click", () => changeLyricScale(0.1));

window.addEventListener("popstate", () => {
  const match = location.hash.match(/^#song-(\d+)$/);
  activeSongId = match ? Number(match[1]) : null;
  render();
});

window.addEventListener("keydown", (event) => {
  if (activeSongId === null || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === "ArrowLeft") moveSong(-1);
  if (event.key === "ArrowRight") moveSong(1);
  if (event.key === "Escape") closeSong();
});

const initialSong = location.hash.match(/^#song-(\d+)$/);
activeSongId = initialSong ? Number(initialSong[1]) : null;
document.querySelector("#night-toggle").setAttribute("aria-label", appShell.classList.contains("is-night") ? "Turn off night mode" : "Turn on night mode");
document.querySelector("#night-toggle").title = document.querySelector("#night-toggle").getAttribute("aria-label");
setLanguage(language);
render();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
}