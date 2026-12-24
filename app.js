const $ = (id) => document.getElementById(id);
const audio = $("audio");
const filesInput = $("audio-files");
let tracks = [];
let playlists = JSON.parse(localStorage.getItem("sonora-playlists") || "[]");
let currentIndex = -1;
let currentPlaylistId = null;
let shuffleOn = false;
let repeatOn = false;
let toastTimer;
let chatHistory = [];

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
function timeLabel(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  return Math.floor(seconds / 60) + ":" + Math.floor(seconds % 60).toString().padStart(2, "0");
}
function showView(view) {
  ["home", "library", "search", "ai", "playlist-detail"].forEach((name) => {
    const el = $(name + "-view");
    if (el) el.classList.toggle("hidden", name !== view);
  });
  $("recent-section").classList.toggle("hidden", view !== "home");
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  if (view === "library") { renderTracks(); renderPlaylists(); }
  if (view === "search") renderSearch($("search-input").value);
  if (view === "ai") $("ai-input").focus();
  if (view === "playlist-detail") renderPlaylistDetail();
}
function addFiles(fileList) {
  const selected = [...fileList].filter((file) => file.type.startsWith("audio/"));
  if (!selected.length) { toast("No se encontraron archivos de audio."); return; }
  selected.forEach((file) => tracks.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    type: "local",
    name: file.name.replace(/\.[^.]+$/, ""),
    artist: "Archivo local",
    url: URL.createObjectURL(file),
    duration: 0,
    favorite: false
  }));
  renderTracks();
  renderLibrary();
  renderSearch($("search-input").value);
  toast(selected.length + " canción(es) añadida(s)");
  filesInput.value = "";
}
function renderLibrary() {
  const list = $("library-list");
  list.innerHTML = tracks.length
    ? '<strong>' + tracks.length + ' canciones</strong><p>Tu música importada está lista.</p><button class="small-light-button" id="open-library">Abrir biblioteca</button>'
    : '<span class="empty-note">♫</span><strong>Tu colección empieza aquí</strong><p>Importa canciones y organiza tus listas.</p><button class="small-light-button" id="library-import">Añadir música</button>';
  const button = $("open-library") || $("library-import");
  button.onclick = () => tracks.length ? showView("library") : filesInput.click();
}
function trackMarkup(track, index, showAdd = true) {
  const addButton = showAdd
    ? '<button class="track-play" data-add="' + index + '" aria-label="Añadir a playlist" title="Añadir a playlist">＋</button>'
    : "";
  return '<div class="track-row"><span class="track-index">' + (index + 1) +
    '</span><div class="track-thumb">♫</div><div class="track-name"><strong>' +
    escapeHtml(track.name) + '</strong><span>' + escapeHtml(track.artist || "Fuente externa") +
    '</span></div><span class="track-duration">' + (track.type === "local" ? timeLabel(track.duration) : track.type.toUpperCase()) +
    '</span>' + addButton + '<button class="track-play" data-play="' + index + '" aria-label="Reproducir">▶</button></div>';
}
function wireTrackButtons(container) {
  container.querySelectorAll("[data-play]").forEach((button) => {
    button.onclick = () => playTrack(Number(button.dataset.play));
  });
  container.querySelectorAll("[data-add]").forEach((button) => {
    button.onclick = () => addTrackToPlaylist(Number(button.dataset.add));
  });
}
function renderTracks() {
  const list = $("track-list");
  list.innerHTML = tracks.length
    ? tracks.map((track, index) => trackMarkup(track, index)).join("")
    : '<div class="empty-state"><span>♫</span><h3>Aún no hay canciones</h3><p>Selecciona archivos de audio para llenar tu biblioteca.</p><button class="primary-button" id="empty-import">Importar canciones</button></div>';
  const emptyButton = $("empty-import");
  if (emptyButton) emptyButton.onclick = () => filesInput.click();
  wireTrackButtons(list);
}
function renderSearch(query) {
  const list = $("search-results");
  const term = (query || "").trim().toLowerCase();
  const found = tracks.map((track, index) => ({ ...track, index }))
    .filter((track) => (track.name + " " + track.artist).toLowerCase().includes(term));
  list.innerHTML = !term
    ? '<div class="empty-state compact-empty">Escribe algo para buscar en tu biblioteca.</div>'
    : found.length
      ? found.map((track) => trackMarkup(track, track.index)).join("")
      : '<div class="empty-state compact-empty">No hay coincidencias todavía.</div>';
  wireTrackButtons(list);
}
function renderPlaylists() {
  const grid = $("playlist-grid");
  grid.innerHTML = playlists.length
    ? playlists.map((playlist) =>
      '<button class="playlist-tile" data-open-playlist="' + escapeHtml(playlist.id) + '"><span>▤</span><strong>' +
      escapeHtml(playlist.name) + '</strong><small>' + playlist.trackIds.length + ' canciones</small></button>'
    ).join("")
    : '<p class="muted">Todavía no has creado playlists.</p>';
  grid.querySelectorAll("[data-open-playlist]").forEach((button) => {
    button.onclick = () => {
      currentPlaylistId = button.dataset.openPlaylist;
      showView("playlist-detail");
    };
  });
}
function renderPlaylistDetail() {
  const playlist = playlists.find((item) => item.id === currentPlaylistId);
  if (!playlist) { showView("library"); return; }
  $("playlist-detail-title").textContent = playlist.name;
  $("playlist-detail-count").textContent = playlist.trackIds.length + " canciones";
  const list = $("playlist-detail-tracks");
  if (!playlist.trackIds.length) {
    list.innerHTML = '<div class="empty-state compact-empty"><span>♫</span><h3>Esta playlist está vacía</h3><p>Añade canciones locales o enlaces oficiales de YouTube y Spotify.</p></div>';
    return;
  }
  list.innerHTML = playlist.trackIds.map((item, index) => {
    const source = item.type === "local" ? "Archivo local" : item.type === "youtube" ? "YouTube" : item.type === "spotify" ? "Spotify" : "Catálogo Sonora";
    return '<div class="track-row"><span class="track-index">' + (index + 1) +
      '</span><div class="track-thumb">♫</div><div class="track-name"><strong>' + escapeHtml(item.name) +
      '</strong><span>' + source + '</span></div><span class="track-duration">' + source +
      '</span><button class="track-play" data-play-playlist="' + index + '" aria-label="Reproducir">▶</button><button class="track-play" data-remove-playlist="' + index + '" aria-label="Quitar">×</button></div>';
  }).join("");
  list.querySelectorAll("[data-play-playlist]").forEach((button) => {
    button.onclick = () => playPlaylistItem(Number(button.dataset.playPlaylist));
  });
  list.querySelectorAll("[data-remove-playlist]").forEach((button) => {
    button.onclick = () => {
      playlist.trackIds.splice(Number(button.dataset.removePlaylist), 1);
      savePlaylists();
      renderPlaylistDetail();
    };
  });
}
function savePlaylists() {
  localStorage.setItem("sonora-playlists", JSON.stringify(playlists));
  renderPlaylists();
  renderLibrary();
}
function createPlaylist() {
  const name = $("playlist-name").value.trim();
  if (!name) return;
  playlists.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name,
    trackIds: []
  });
  savePlaylists();
  $("playlist-dialog").close();
  $("playlist-name").value = "";
  toast("Playlist creada: " + name);
}
function addTrackToPlaylist(index) {
  const track = tracks[index];
  if (!track) return;
  if (!playlists.length) { toast("Crea una playlist primero."); return; }
  const names = playlists.map((item, i) => (i + 1) + ". " + item.name).join("\n");
  const answer = prompt("¿A qué playlist quieres añadirla? Escribe su número o nombre:\n" + names);
  if (answer === null) return;
  const playlist = playlists[Number(answer) - 1] ||
    playlists.find((item) => item.name.toLowerCase() === answer.trim().toLowerCase());
  if (!playlist) { toast("No encontré esa playlist."); return; }
  if (!playlist.trackIds.some((item) => item.id === track.id)) {
    playlist.trackIds.push({ id: track.id, type: "local", name: track.name, artist: track.artist });
  }
  savePlaylists();
  toast("Añadida a " + playlist.name);
}
function parseExternalLink(raw) {
  let url;
  try { url = new URL(raw.trim()); } catch { return null; }
  const host = url.hostname.replace(/^www\./, "");
  if (host === "youtu.be" || host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    let videoId = "";
    if (host === "youtu.be") videoId = url.pathname.slice(1).split("/")[0];
    else if (url.pathname === "/watch") videoId = url.searchParams.get("v") || "";
    else if (/^\/(shorts|embed|live)\//.test(url.pathname)) videoId = url.pathname.split("/")[2] || "";
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
    return { id: "yt-" + videoId, type: "youtube", name: "Vídeo de YouTube · " + videoId, artist: "YouTube", videoId };
  }
  if (host === "open.spotify.com" || host === "spotify.link") {
    if (host === "spotify.link") return null;
    const match = url.pathname.match(/^\/(track|album|playlist|artist|episode|show)\/([a-zA-Z0-9]+)\/?$/);
    if (!match) return null;
    return {
      id: "sp-" + match[2], type: "spotify",
      name: "Contenido de Spotify · " + match[1],
      artist: "Spotify",
      embedUrl: "https://open.spotify.com/embed/" + match[1] + "/" + match[2]
    };
  }
  return null;
}
function addExternalLink() {
  const playlist = playlists.find((item) => item.id === currentPlaylistId);
  if (!playlist) return;
  const link = prompt("Pega un enlace de YouTube o Spotify (contenido oficial):");
  if (!link) return;
  const item = parseExternalLink(link);
  if (!item) { toast("Enlace no reconocido. Usa una URL de vídeo de YouTube o contenido de open.spotify.com."); return; }
  if (!playlist.trackIds.some((existing) => existing.id === item.id)) playlist.trackIds.push(item);
  savePlaylists();
  renderPlaylistDetail();
  toast("Añadido a " + playlist.name);
}
function openExternalPlayer(item) {
  const frame = $("source-dialog-frame");
  $("source-dialog-title").textContent = item.name;
  if (item.type === "youtube") {
    frame.innerHTML = '<iframe title="Reproductor oficial de YouTube" width="100%" height="260" src="https://www.youtube.com/embed/' +
      encodeURIComponent(item.videoId) + '?autoplay=1&rel=0" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
  } else if (item.type === "spotify") {
    frame.innerHTML = '<iframe title="Reproductor oficial de Spotify" style="border:0;border-radius:12px" src="' +
      escapeHtml(item.embedUrl) + '" width="100%" height="352" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>';
  }
  $("source-player-dialog").showModal();
}
function playPlaylistItem(index) {
  const playlist = playlists.find((item) => item.id === currentPlaylistId);
  const item = playlist?.trackIds[index];
  if (!item) return;
  if (item.type === "youtube" || item.type === "spotify") { openExternalPlayer(item); return; }
  const localIndex = tracks.findIndex((track) => track.id === item.id);
  if (localIndex < 0) { toast("Vuelve a importar ese archivo local para reproducirlo."); return; }
  playTrack(localIndex);
}
function playTrack(index) {
  const track = tracks[index];
  if (!track) return;
  if (track.type !== "local") { openExternalPlayer(track); return; }
  currentIndex = index;
  audio.src = track.url;
  audio.play().then(updatePlayer).catch(() => toast("No se pudo reproducir este archivo."));
  $("now-title").textContent = track.name;
  $("now-artist").textContent = track.artist;
  $("like-button").textContent = track.favorite ? "♥" : "♡";
  $("like-button").classList.toggle("liked", track.favorite);
  renderTracks();
}
function updatePlayer() { $("play").textContent = audio.paused ? "▶" : "Ⅱ"; }
function togglePlay() {
  if (currentIndex < 0) {
    if (tracks.length) playTrack(0);
    else filesInput.click();
    return;
  }
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
  updatePlayer();
}
function nextTrack() {
  if (!tracks.length) return;
  let index = shuffleOn && tracks.length > 1
    ? Math.floor(Math.random() * tracks.length)
    : (currentIndex + 1) % tracks.length;
  if (shuffleOn && tracks.length > 1 && index === currentIndex) index = (index + 1) % tracks.length;
  playTrack(index);
}
function previousTrack() {
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  if (tracks.length) playTrack((currentIndex - 1 + tracks.length) % tracks.length);
}
async function askSonora(message) {
  const box = $("ai-messages");
  const user = document.createElement("div");
  user.className = "chat-bubble user";
  user.textContent = message;
  box.append(user);
  const pending = document.createElement("div");
  pending.className = "chat-bubble assistant";
  pending.textContent = "Sonora AI está pensando…";
  box.append(pending);
  box.scrollTop = box.scrollHeight;
  $("ai-send").disabled = true;
  try {
    const response = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history: chatHistory.slice(-10) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No se pudo conectar con Sonora AI.");
    pending.textContent = data.reply;
    chatHistory.push({ role: "user", text: message }, { role: "model", text: data.reply });
    chatHistory = chatHistory.slice(-12);
  } catch (error) {
    pending.textContent = error.message;
    $("ai-status").innerHTML = "<i class='status-warning'></i> Revisa la configuración del servidor";
  } finally {
    $("ai-send").disabled = false;
    box.scrollTop = box.scrollHeight;
  }
}

filesInput.addEventListener("change", (event) => addFiles(event.target.files));
["upload-top", "welcome-import", "card-import", "library-add"].forEach((id) => {
  $(id).onclick = () => filesInput.click();
});
$("new-playlist").onclick = $("card-playlist").onclick = $("playlist-add-inline").onclick = () => $("playlist-dialog").showModal();
$("create-playlist").onclick = (event) => { event.preventDefault(); createPlaylist(); };
$("playlist-form").addEventListener("submit", (event) => { event.preventDefault(); createPlaylist(); });
document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});
$("see-library").onclick = () => showView("library");
$("open-ai").onclick = $("card-ai").onclick = () => showView("ai");
$("search-input").addEventListener("focus", () => showView("search"));
$("search-input").addEventListener("input", (event) => { showView("search"); renderSearch(event.target.value); });
$("playlist-back").onclick = () => showView("library");
$("playlist-add-link").onclick = addExternalLink;
$("close-external-player").onclick = () => {
  $("external-player-wrap").classList.add("hidden");
  $("external-player").innerHTML = "";
};
$("source-dialog-close").onclick = () => $("source-player-dialog").close();
$("play").onclick = togglePlay;
$("next").onclick = nextTrack;
$("previous").onclick = previousTrack;
$("like-button").onclick = () => {
  if (currentIndex < 0) return;
  tracks[currentIndex].favorite = !tracks[currentIndex].favorite;
  $("like-button").textContent = tracks[currentIndex].favorite ? "♥" : "♡";
  $("like-button").classList.toggle("liked", tracks[currentIndex].favorite);
  toast("Favoritos actualizados");
};
$("shuffle").onclick = () => { shuffleOn = !shuffleOn; $("shuffle").classList.toggle("active", shuffleOn); };
$("repeat").onclick = () => { repeatOn = !repeatOn; $("repeat").classList.toggle("active", repeatOn); };
audio.addEventListener("play", updatePlayer);
audio.addEventListener("pause", updatePlayer);
audio.addEventListener("loadedmetadata", () => {
  if (currentIndex >= 0) { tracks[currentIndex].duration = audio.duration; renderTracks(); }
  $("duration").textContent = timeLabel(audio.duration);
});
audio.addEventListener("timeupdate", () => {
  $("current-time").textContent = timeLabel(audio.currentTime);
  $("progress").value = audio.duration ? audio.currentTime / audio.duration * 100 : 0;
});
audio.addEventListener("ended", () => {
  if (repeatOn && currentIndex >= 0) { audio.currentTime = 0; audio.play(); }
  else nextTrack();
});
$("progress").oninput = (event) => {
  if (audio.duration) audio.currentTime = audio.duration * Number(event.target.value) / 100;
};
$("volume").oninput = (event) => { audio.volume = Number(event.target.value); };
audio.volume = 0.8;
$("ai-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("ai-input");
  const message = input.value.trim();
  if (!message) return;
  input.value = "";
  askSonora(message);
});
$("back").onclick = () => showView("home");
$("forward").onclick = () => showView("library");
renderLibrary();
renderTracks();
renderPlaylists();
