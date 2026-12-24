const $ = (id) => document.getElementById(id);
function bind(id, event, handler) {
  const element = $(id);
  if (!element) {
    console.warn("Sonora AI: no se encontró el elemento #" + id);
    return null;
  }
  element.addEventListener(event, handler);
  return element;
}
const audio = $("audio");
const filesInput = $("audio-files");
let tracks = [];
let catalogItems = [];
let currentArtistName = "";
let playlists = JSON.parse(localStorage.getItem("sonora-playlists") || "[]");
let currentIndex = -1;
let currentPlaylistId = null;
let shuffleOn = false;
let repeatOn = false;
let toastTimer;
let chatHistory = [];
const AI_DAILY_LIMIT = 20;
const recapKey = "sonora-recap-plays";
function recapHistory(){try{return JSON.parse(localStorage.getItem(recapKey)||"[]")}catch{return []}}
function recordPlay(track){const now=new Date();if(now.getFullYear()!==2027)return;const history=recapHistory();history.push({name:String(track.name||"Sin título").slice(0,120),artist:String(track.artist||"Desconocido").slice(0,100),at:now.toISOString(),type:track.type||"local"});localStorage.setItem(recapKey,JSON.stringify(history.slice(-5000)));}
function renderRecap(){const history=recapHistory().filter(x=>new Date(x.at).getFullYear()===2027);const unlocked=new Date()>=new Date("2028-01-01T00:00:00");const msg=$("recap-message");if(msg)msg.textContent=unlocked?"¡Tu año musical está aquí! Estas son las estadísticas guardadas en este navegador durante 2027.":"Sonora Recap 2027 se desbloqueará el 1 de enero de 2028. Escucha música durante 2027 para ir creando tus estadísticas.";const status=$("recap-status");if(status)status.textContent=unlocked?"Disponible":"Se desbloquea en 2028";const artists=new Set(history.map(x=>x.artist).filter(Boolean));const songs=new Set(history.map(x=>x.name));if($("recap-plays"))$("recap-plays").textContent=history.length;if($("recap-artists"))$("recap-artists").textContent=artists.size;if($("recap-tracks"))$("recap-tracks").textContent=songs.size;}
const aiUsageKey = "sonora-ai-usage-" + new Date().toISOString().slice(0, 10);
function aiCreditsUsed() { return Number(localStorage.getItem(aiUsageKey) || 0); }
function updateAiCredits() { const left = Math.max(0, AI_DAILY_LIMIT - aiCreditsUsed()); const el = $("ai-credits"); if (el) el.textContent = left ? left + " de " + AI_DAILY_LIMIT + " créditos disponibles hoy (este navegador)" : "No tienes créditos de Sonora AI por hoy. Vuelve mañana."; const send = $("ai-send"); if (send) send.disabled = left === 0; }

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
  ["home", "library", "search", "catalog", "radio", "ai", "recap", "playlist-detail", "artist-detail"].forEach((name) => {
    const el = $(name + "-view");
    if (el) el.classList.toggle("hidden", name !== view);
  });
  const recentSection = $("recent-section");
  if (recentSection) recentSection.classList.toggle("hidden", view !== "home");
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  if (view === "library") { renderTracks(); renderPlaylists(); }
  if (view === "search" && $("search-input")) renderSearch($("search-input").value);
  if (view === "catalog") loadSonoraCatalog();
  if (view === "radio") window.sonoraRadio?.load();
  if (view === "ai" && $("ai-input")) $("ai-input").focus();
  if (view === "recap") renderRecap();
  if (view === "playlist-detail") renderPlaylistDetail();
  if (view === "artist-detail") renderArtistDetail();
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
function exportPlaylist(format) {
  const playlist = playlists.find(item => item.id === currentPlaylistId); if (!playlist) return;
  let content, mime, ext;
  if (format === "csv") { const rows = [["name","artist","type","url"], ...playlist.trackIds.map(item => [item.name || "",item.artist || "",item.type || "",item.type === "youtube" && item.videoId ? "https://www.youtube.com/watch?v=" + item.videoId : item.embedUrl || ""])]; content = rows.map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\n"); mime = "text/csv;charset=utf-8"; ext = "csv"; }
  else { content = JSON.stringify({schema:"sonora-playlist-v1",exportedAt:new Date().toISOString(),playlist:{name:playlist.name,trackIds:playlist.trackIds.filter(item => item.type !== "local" || !item.url)}},null,2); mime = "application/json"; ext = "json"; }
  const url = URL.createObjectURL(new Blob([content],{type:mime})); const link=document.createElement("a"); link.href=url; link.download=playlist.name.replace(/[^a-z0-9_-]/gi,"-")+"."+ext; link.click(); URL.revokeObjectURL(url); toast("Playlist exportada como "+ext.toUpperCase());
}
function importPlaylistFile(file) { if(!file)return; const reader=new FileReader(); reader.onload=()=>{try{const data=JSON.parse(String(reader.result||"{}"));const src=data.playlist||data;if(!src||typeof src.name!=="string"||!Array.isArray(src.trackIds))throw new Error("Formato de playlist no válido.");const items=src.trackIds.filter(x=>x&&["youtube","youtube-playlist","spotify","catalog","local"].includes(x.type)&&typeof x.name==="string").map(x=>({...x,id:x.id||crypto.randomUUID?.()||String(Date.now()+Math.random()),url:undefined}));playlists.push({id:crypto.randomUUID?.()||String(Date.now()),name:src.name.slice(0,40),trackIds:items});savePlaylists();toast("Playlist importada. Los archivos locales deben reimportarse.");}catch(e){toast(e.message||"No se pudo importar la playlist.");}$("playlist-import-file").value="";};reader.readAsText(file);}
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
    const thumb = item.type === "youtube" && item.videoId ? '<img src="https://i.ytimg.com/vi/' + encodeURIComponent(item.videoId) + '/hqdefault.jpg" alt="" loading="lazy">' : item.coverUrl ? '<img src="' + escapeHtml(item.coverUrl) + '" alt="" loading="lazy">' : "♫";
    return '<div class="track-row"><span class="track-index">' + (index + 1) +
      '</span><div class="track-thumb">' + thumb + '</div><div class="track-name"><strong>' + escapeHtml(item.name) +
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
  if (window.sonoraCloud?.savePlaylists) window.sonoraCloud.savePlaylists(playlists).catch((error) => console.warn("Sonora cloud sync:", error));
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
    const listId = url.searchParams.get("list");
    if (listId && /^[a-zA-Z0-9_-]{8,80}$/.test(listId) && !url.searchParams.get("v")) return { id: "yt-list-" + listId, type: "youtube-playlist", name: "Playlist de YouTube", artist: "YouTube", listId, embedUrl: "https://www.youtube-nocookie.com/embed/videoseries?list=" + encodeURIComponent(listId) };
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
  if (item.type === "youtube" || item.type === "youtube-playlist") {
    const source = item.type === "youtube-playlist" ? item.embedUrl : "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(item.videoId) + "?autoplay=1&rel=0";
    frame.innerHTML = '<iframe title="Reproductor oficial de YouTube" width="100%" height="260" src="' + escapeHtml(source) + '" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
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
  if (item.type === "youtube" || item.type === "youtube-playlist" || item.type === "spotify") { openExternalPlayer(item); recordPlay(item); return; }
  const localIndex = tracks.findIndex((track) => track.id === item.id);
  if (localIndex < 0) { toast("Vuelve a importar ese archivo local para reproducirlo."); return; }
  playTrack(localIndex);
}
function playTrack(index) {
  const track = tracks[index];
  if (!track) return;
  if (track.type !== "local" && !(track.type === "catalog" && track.url)) { openExternalPlayer(track); recordPlay(track); return; }
  recordPlay(track);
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
function renderArtistDetail() {
  const name = currentArtistName;
  const items = catalogItems.filter(item => String(item.artist || "Artista independiente").trim() === name);
  $("artist-detail-name").textContent = name || "Artista";
  $("artist-detail-count").textContent = items.length + " canción(es) en el catálogo Sonora";
  const cover = items.find(item => item.coverUrl)?.coverUrl;
  $("artist-detail-cover").innerHTML = cover ? '<img src="' + escapeHtml(cover) + '" alt="Imagen de ' + escapeHtml(name) + '">' : "♫";
  $("artist-detail-description").textContent = "Música publicada por " + name + " en el catálogo de Sonora.";
  const list = $("artist-detail-tracks");
  list.innerHTML = items.map((item,index) => '<div class="track-row"><span class="track-index">' + (index+1) + '</span><div class="track-thumb">♫</div><div class="track-name"><strong>' + escapeHtml(item.title) + '</strong><span>' + escapeHtml(item.album || item.genre || "Sonora") + '</span></div><span class="track-duration">SONORA</span>' + (item.audioUrl ? '<button class="track-play" data-artist-play="' + escapeHtml(item.id) + '">▶</button>' : '<span></span>') + '</div>').join("") || '<div class="empty-state compact-empty">Este artista todavía no tiene canciones publicadas.</div>';
  list.querySelectorAll("[data-artist-play]").forEach(button => button.addEventListener("click", () => {
    const item = items.find(entry => entry.id === button.dataset.artistPlay);
    if (!item?.audioUrl) return;
    const track = {id:item.id,type:"catalog",name:item.title,artist:item.artist || name,url:item.audioUrl,duration:0,favorite:false};
    tracks = tracks.filter(existing => existing.id !== track.id);
    tracks.push(track);
    playTrack(tracks.length-1);
  }));
}
bind("artist-detail-back", "click", () => showView("catalog"));
\nasync function loadSonoraCatalog() {
  const grid = $("catalog-grid");
  const status = $("catalog-status");
  if (!grid) return;
  if (!window.sonoraCloud?.getCatalog) {
    grid.innerHTML = '<div class="empty-state compact-empty">El catálogo estará disponible cuando Firebase esté conectado.</div>';
    if (status) status.textContent = "Sin conexión";
    return;
  }
  try {
    const items = await window.sonoraCloud.getCatalog();
    catalogItems = items;
    if (!items.length) {
      grid.innerHTML = '<div class="empty-state compact-empty"><span>♫</span><h3>El catálogo está comenzando</h3><p>Pronto habrá canciones propias o con licencia para Sonora.</p></div>';
      if (status) status.textContent = "0 canciones publicadas";
      return;
    }
    const artistGroups = new Map();
    items.forEach(item => {
      const name = String(item.artist || "Artista independiente").trim();
      if (!artistGroups.has(name)) artistGroups.set(name, []);
      artistGroups.get(name).push(item);
    });
    const artistGrid = $("catalog-artists");
    if (artistGrid) {
      artistGrid.innerHTML = [...artistGroups.entries()].map(([name, songs]) => {
        const cover = songs.find(song => song.coverUrl)?.coverUrl;
        return '<button class="artist-card" data-artist-name="' + escapeHtml(name) + '">' +
          '<span class="artist-avatar">' + (cover ? '<img src="' + escapeHtml(cover) + '" alt="" loading="lazy">' : '♫') + '</span>' +
          '<strong>' + escapeHtml(name) + '</strong><small>' + songs.length + ' canción(es)</small></button>';
      }).join("");
      artistGrid.querySelectorAll("[data-artist-name]").forEach(button => {
        button.addEventListener("click", () => {
          currentArtistName = button.dataset.artistName;
          showView("artist-detail");
        });
      });
    }
    grid.innerHTML = items.map((item) => '<article class="catalog-track"><div class="catalog-cover">' +
      (item.coverUrl ? '<img src="' + escapeHtml(item.coverUrl) + '" alt="Portada de ' + escapeHtml(item.title) + '" loading="lazy">' : '♫') +
      '</div><div class="catalog-track-info"><strong>' + escapeHtml(item.title) + '</strong><span>' +
      escapeHtml(item.artist || "Artista independiente") + (item.album ? " · " + escapeHtml(item.album) : "") +
      '</span><small>' + escapeHtml(item.genre || "Sonora") + '</small></div>' +
      (item.audioUrl ? '<button class="primary-button compact" data-catalog-play="' + escapeHtml(item.id) + '">▶ Escuchar</button>' : '') +
      '</article>').join("");
    grid.querySelectorAll("[data-catalog-play]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = items.find((entry) => entry.id === button.dataset.catalogPlay);
        if (!item?.audioUrl) return;
        const catalogTrack = { id: item.id, type: "catalog", name: item.title, artist: item.artist || "Sonora", url: item.audioUrl, duration: 0, favorite: false };
        tracks = tracks.filter((track) => track.id !== catalogTrack.id);
        tracks.push(catalogTrack);
        playTrack(tracks.length - 1);
      });
    });
    if (status) status.textContent = items.length + " canciones";
  } catch (error) {
    console.error("Sonora catalog:", error);
    grid.innerHTML = '<div class="empty-state compact-empty">No se pudo cargar el catálogo. Comprueba la conexión de Firebase.</div>';
    if (status) status.textContent = "Error de conexión";
  }
}
window.addEventListener("sonora:cloud-playlists", (event) => {
  if (!Array.isArray(event.detail)) return;
  playlists = event.detail;
  localStorage.setItem("sonora-playlists", JSON.stringify(playlists));
  renderPlaylists();
  renderLibrary();
});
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
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 40000);
  if (aiCreditsUsed() >= AI_DAILY_LIMIT) { clearTimeout(timeoutId); pending.textContent = "No tienes créditos de Sonora AI. Vuelve mañana para recibir otros 20 créditos."; updateAiCredits(); $("ai-send").disabled = false; return; }
  try {
    const response = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history: chatHistory.slice(-10), selection: $("ai-model")?.value || "gemini:gemini-3.5-flash-lite" }),
      signal: controller.signal
    });
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error("El servidor devolvió una respuesta no válida. Inténtalo de nuevo."); }
    if (!response.ok) throw new Error((data.error || "No se pudo conectar con Sonora AI.") + (data.details ? " · " + data.details : ""));
    if (!data.reply) throw new Error("Sonora AI no recibió una respuesta. Inténtalo de nuevo.");
    pending.textContent = data.reply;
    localStorage.setItem(aiUsageKey, String(aiCreditsUsed() + 1)); updateAiCredits();
    chatHistory.push({ role: "user", text: message }, { role: "model", text: data.reply });
    chatHistory = chatHistory.slice(-12);
  } catch (error) {
    pending.textContent = error.name === "AbortError"
      ? "La respuesta tardó demasiado. Comprueba la conexión o inténtalo otra vez."
      : (error.message || "No se pudo conectar con Sonora AI.");
    $("ai-status").innerHTML = "<i class='status-warning'></i> " + (error.name === "AbortError" ? "Tiempo de espera agotado" : "Revisa la conexión del proveedor de IA");
  } finally {
    clearTimeout(timeoutId);
    updateAiCredits();
    box.scrollTop = box.scrollHeight;
  }
}

bind("audio-files", "change", (event) => addFiles(event.target.files));
["upload-top", "welcome-import", "card-import", "library-add"].forEach((id) => {
  bind(id, "click", () => filesInput && filesInput.click());
});
["new-playlist", "card-playlist", "playlist-add-inline"].forEach((id) => {
  bind(id, "click", () => $("playlist-dialog")?.showModal());
});
bind("create-playlist", "click", (event) => { event.preventDefault(); createPlaylist(); });
bind("playlist-form", "submit", (event) => { event.preventDefault(); createPlaylist(); });
document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});
bind("see-library", "click", () => showView("library"));
["open-ai", "card-ai"].forEach((id) => bind(id, "click", () => showView("ai")));
bind("search-input", "focus", () => showView("search"));
bind("search-input", "input", (event) => { showView("search"); renderSearch(event.target.value); });
bind("playlist-back", "click", () => showView("library"));
bind("playlist-add-link", "click", addExternalLink);
bind("playlist-export-json", "click", () => exportPlaylist("json"));
bind("playlist-export-csv", "click", () => exportPlaylist("csv"));
bind("playlist-import", "click", () => $("playlist-import-file")?.click());
bind("playlist-import-file", "change", event => importPlaylistFile(event.target.files?.[0]));
bind("close-external-player", "click", () => {
  $("external-player-wrap")?.classList.add("hidden");
  if ($("external-player")) $("external-player").innerHTML = "";
});
bind("source-dialog-close", "click", () => $("source-player-dialog")?.close());
bind("play", "click", togglePlay);
bind("next", "click", nextTrack);
bind("previous", "click", previousTrack);
bind("like-button", "click", () => {
  if (currentIndex < 0) return;
  tracks[currentIndex].favorite = !tracks[currentIndex].favorite;
  $("like-button").textContent = tracks[currentIndex].favorite ? "♥" : "♡";
  $("like-button").classList.toggle("liked", tracks[currentIndex].favorite);
  toast("Favoritos actualizados");
});
bind("shuffle", "click", () => { shuffleOn = !shuffleOn; $("shuffle")?.classList.toggle("active", shuffleOn); });
bind("repeat", "click", () => { repeatOn = !repeatOn; $("repeat")?.classList.toggle("active", repeatOn); });
bind("audio", "play", updatePlayer);
bind("audio", "pause", updatePlayer);
bind("audio", "loadedmetadata", () => {
  if (currentIndex >= 0) { tracks[currentIndex].duration = audio.duration; renderTracks(); }
  if ($("duration")) $("duration").textContent = timeLabel(audio.duration);
});
bind("audio", "timeupdate", () => {
  if ($("current-time")) $("current-time").textContent = timeLabel(audio.currentTime);
  if ($("progress")) $("progress").value = audio.duration ? audio.currentTime / audio.duration * 100 : 0;
});
bind("audio", "ended", () => {
  if (repeatOn && currentIndex >= 0) { audio.currentTime = 0; audio.play(); }
  else nextTrack();
});
bind("progress", "input", (event) => {
  if (audio?.duration) audio.currentTime = audio.duration * Number(event.target.value) / 100;
});
bind("volume", "input", (event) => { if (audio) audio.volume = Number(event.target.value); });
if (audio) audio.volume = 0.8;
bind("ai-model", "change", () => toast("Modelo seleccionado: " + $("ai-model").selectedOptions[0].text));
bind("catalog-search","input",()=>{const term=$("catalog-search").value.trim().toLowerCase();document.querySelectorAll("#catalog-grid .catalog-track").forEach(card=>card.classList.toggle("hidden",!card.textContent.toLowerCase().includes(term)));});
bind("catalog-add-link","click",()=>{if(!playlists.length){toast("Crea una playlist primero.");return;}const answer=prompt("¿A qué playlist quieres añadir el enlace?\n"+playlists.map((p,i)=>(i+1)+". "+p.name).join("\n"));if(answer===null)return;const pl=playlists[Number(answer)-1]||playlists.find(p=>p.name.toLowerCase()===answer.trim().toLowerCase());if(!pl){toast("No encontré esa playlist.");return;}const raw=prompt("Pega un enlace oficial de una canción o playlist de YouTube/Spotify:");if(!raw)return;const item=parseExternalLink(raw);if(!item){toast("Enlace no reconocido.");return;}if(!pl.trackIds.some(x=>x.id===item.id))pl.trackIds.push(item);savePlaylists();toast("Enlace añadido a "+pl.name);});
updateAiCredits();
bind("ai-form", "submit", (event) => {
  event.preventDefault();
  const input = $("ai-input");
  const message = input?.value.trim();
  if (!message) return;
  input.value = "";
  askSonora(message);
});
bind("account-button", "click", () => $("account-dialog")?.showModal());
bind("account-dialog-close", "click", () => $("account-dialog")?.close());
document.querySelectorAll("[data-auth-provider]").forEach((button) => {
  button.addEventListener("click", async () => {
    button.disabled = true;
    try { await window.sonoraCloud?.signIn(button.dataset.authProvider); }
    catch (error) { toast(error.message || "No se pudo iniciar sesión. Comprueba que el proveedor esté habilitado en Firebase."); }
    finally { button.disabled = false; }
  });
});
bind("email-auth-form", "submit", async (event) => {
  event.preventDefault();
  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const createAccount = $("email-auth-submit").dataset.mode === "create";
  try { await window.sonoraCloud?.signInEmail(email, password, createAccount); }
  catch (error) { toast(error.message || "No se pudo acceder con ese correo."); }
});
bind("email-auth-toggle", "click", () => {
  const creating = $("email-auth-submit").dataset.mode !== "create";
  $("email-auth-submit").dataset.mode = creating ? "create" : "login";
  $("email-auth-submit").textContent = creating ? "Crear cuenta" : "Iniciar sesión";
  $("email-auth-toggle").textContent = creating ? "Ya tengo una cuenta" : "Crear una cuenta nueva";
  $("auth-password").autocomplete = creating ? "new-password" : "current-password";
});
bind("guest-sign-in", "click", async () => {
  try { await window.sonoraCloud?.signInGuest(); }
  catch (error) { toast(error.message || "No se pudo crear la sesión de invitado. Habilita Anónimo en Firebase."); }
});
bind("google-sign-out", "click", async () => {
  try { await window.sonoraCloud?.signOut(); $("account-dialog")?.close(); }
  catch (error) { toast(error.message || "No se pudo cerrar sesión."); }
});
window.addEventListener("sonora:auth-state", (event) => {
  const user = event.detail;
  const button = $("account-button");
  const title = $("account-title");
  const description = $("account-description");
  const signOut = $("google-sign-out");
  if (button) button.textContent = user ? (user.displayName || (user.isAnonymous ? "Invitado" : user.email) || "Mi cuenta").slice(0, 22) : "Iniciar sesión";
  if (title) title.textContent = user ? "Tu cuenta está conectada" : "Elige cómo entrar";
  if (description) description.textContent = user ? (user.isAnonymous ? "Sesión de invitado: " + (user.displayName || "Sonora Guest") + ". Guarda tus listas en esta cuenta." : "Sesión iniciada como " + (user.email || user.displayName) + ". Tus playlists se sincronizan con Firestore.") : "Conecta tu cuenta para sincronizar tus playlists.";
  if (signOut) signOut.classList.toggle("hidden", !user);
  document.querySelectorAll("[data-auth-provider], #email-auth-form, #guest-sign-in, #auth-help, #email-auth-toggle").forEach((el) => el.classList.toggle("hidden", !!user));
});

bind("back", "click", () => showView("home"));
bind("forward", "click", () => showView("library"));
renderLibrary();
renderTracks();
renderPlaylists();
renderRecap();
let sonoraSecretBuffer="";
document.addEventListener("keydown",event=>{if(event.target instanceof HTMLElement&&["INPUT","TEXTAREA","SELECT"].includes(event.target.tagName))return;if(event.ctrlKey||event.altKey||event.metaKey||event.key.length!==1)return;sonoraSecretBuffer=(sonoraSecretBuffer+event.key.toLowerCase()).slice(-6);if(sonoraSecretBuffer==="sonora"){document.documentElement.classList.add("sonora-secret");toast("✦ Easter egg desbloqueado: ¡el universo Sonora te escucha!");setTimeout(()=>document.documentElement.classList.remove("sonora-secret"),5000);sonoraSecretBuffer="";}});
