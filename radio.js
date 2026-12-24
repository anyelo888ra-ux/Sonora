(() => {
  const $ = (id) => document.getElementById(id);
  const API = "https://de1.api.radio-browser.info/json";
  let stations = [];
  let map = null;
  let markers = [];
  let loaded = false;
  let playingId = null;
  const audio = $("radio-audio");

  function safe(value) { return String(value || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function stationLabel(s) { return [s.name, s.state, s.country, s.tags].filter(Boolean).join(" ").toLowerCase(); }
  function validStation(s) { return s && s.stationuuid && (s.url_resolved || s.url) && Number.isFinite(Number(s.geo_lat)) && Number.isFinite(Number(s.geo_long)); }
  function initMap() {
    if (map || !window.L || !$("radio-map")) return;
    map = L.map("radio-map", {worldCopyJump:true}).setView([20, 0], 2);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
  }
  function playStation(station) {
    const url = station.url_resolved || station.url;
    if (!url || !audio) return;
    playingId = station.stationuuid;
    audio.src = url;
    audio.play().then(() => {
      $("radio-now-name").textContent = station.name || "Emisora";
      $("radio-now-location").textContent = [station.state, station.country, station.language].filter(Boolean).join(" · ") || "Ubicación no especificada";
      renderStations();
    }).catch(() => {
      if (window.toast) toast("No se pudo reproducir esta emisora. Puede estar fuera de línea o bloquear la reproducción.");
    });
  }
  function renderStations() {
    const list = $("radio-stations");
    if (!list) return;
    const term = ($("radio-search")?.value || "").trim().toLowerCase();
    const country = $("radio-country")?.value || "";
    const filtered = stations.filter(s => (!term || stationLabel(s).includes(term)) && (!country || s.countrycode === country));
    $("radio-results-count").textContent = filtered.length.toLocaleString();
    $("radio-count").textContent = filtered.length + " emisoras con ubicación";
    list.innerHTML = filtered.slice(0, 120).map(s => `
      <button class="radio-station ${playingId === s.stationuuid ? "is-playing" : ""}" data-station="${safe(s.stationuuid)}">
        <span class="radio-station-dot">●</span><span class="radio-station-info"><strong>${safe(s.name || "Emisora sin nombre")}</strong><small>${safe([s.state,s.country].filter(Boolean).join(", ") || "Ubicación no indicada")}</small><small>${safe((s.tags || "").split(",").slice(0,3).join(" · ") || "Radio en directo")}</small></span><span class="radio-play-icon">▶</span>
      </button>`).join("") || '<div class="empty-state compact-empty">No hay emisoras que coincidan con tu búsqueda.</div>';
    list.querySelectorAll("[data-station]").forEach(button => {
      button.addEventListener("click", () => {
        const station = filtered.find(s => s.stationuuid === button.dataset.station);
        if (station) playStation(station);
      });
    });
    markers.forEach(marker => {
      const s = marker.station;
      marker.setOpacity((!term || stationLabel(s).includes(term)) && (!country || s.countrycode === country) ? 1 : 0.15);
    });
  }
  function renderCountries() {
    const select = $("radio-country");
    if (!select) return;
    const selected = select.value;
    const countries = [...new Map(stations.filter(s => s.countrycode).map(s => [s.countrycode, s.country || s.countrycode])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
    select.innerHTML = '<option value="">Todos los países</option>' + countries.map(([code,name]) => '<option value="'+safe(code)+'">'+safe(name)+'</option>').join("");
    select.value = selected;
  }
  function renderMap() {
    initMap();
    if (!map) return;
    markers.forEach(marker => marker.remove());
    markers = [];
    const grouped = new Map();
    stations.forEach(s => {
      const key = Number(s.geo_lat).toFixed(2)+","+Number(s.geo_long).toFixed(2);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(s);
    });
    grouped.forEach(group => {
      const s = group[0];
      const marker = L.circleMarker([Number(s.geo_lat),Number(s.geo_long)], {
        radius: Math.min(10, 4 + Math.log2(group.length)), color:"#a5ef69", fillColor:"#a5ef69", fillOpacity:.8, weight:1
      }).addTo(map);
      marker.station = s;
      marker.bindPopup('<strong>'+safe(s.name)+'</strong><br>'+safe([s.state,s.country].filter(Boolean).join(", "))+'<br><button class="radio-popup-play" type="button">▶ Escuchar</button>');
      marker.on("popupopen", event => {
        const button = event.popup.getElement()?.querySelector(".radio-popup-play");
        if (button) button.addEventListener("click", () => playStation(s), {once:true});
      });
      markers.push(marker);
    });
  }
  async function load(force=false) {
    if (loaded && !force) { initMap(); if(map) setTimeout(()=>map.invalidateSize(),100); renderStations(); return; }
    const list = $("radio-stations");
    if (list) list.innerHTML = '<div class="empty-state compact-empty">Buscando emisoras del mundo…</div>';
    try {
      const response = await fetch(API + "/stations/search?hidebroken=true&has_geo_info=true&limit=1000&order=clickcount&reverse=true");
      if (!response.ok) throw new Error("Radio Browser respondió "+response.status);
      const data = await response.json();
      stations = data.filter(validStation);
      loaded = true;
      renderCountries();
      renderMap();
      renderStations();
      if (map) setTimeout(()=>map.invalidateSize(),150);
    } catch (error) {
      if (list) list.innerHTML = '<div class="empty-state compact-empty">No se pudo cargar Radio Mundial. Inténtalo de nuevo más tarde.</div>';
      $("radio-count").textContent = "Servicio no disponible";
      console.warn("Sonora Radio:", error);
    }
  }
  $("radio-search")?.addEventListener("input", renderStations);
  $("radio-country")?.addEventListener("change", renderStations);
  $("radio-refresh")?.addEventListener("click", () => load(true));
  window.sonoraRadio = {load};
})();