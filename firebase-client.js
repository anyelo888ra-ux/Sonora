(() => {
  const configEndpoint = "/api/firebase-config";
  let auth = null;
  let db = null;
  let currentUser = null;
  let cloudReady = false;

  async function initialize() {
    try {
      const response = await fetch(configEndpoint, { headers: { Accept: "application/json" } });
      const config = await response.json();
      if (!response.ok) throw new Error(config.error || "No se pudo cargar Firebase.");
      if (!window.firebase) throw new Error("No se cargó el SDK de Firebase.");
      const app = window.firebase.apps.length ? window.firebase.app() : window.firebase.initializeApp(config);
      auth = app.auth();
      db = app.firestore();
      auth.onAuthStateChanged(async (user) => {
        currentUser = user || null;
        cloudReady = false;
        if (user?.isAnonymous && !user.displayName) { const guestWords = ["luna","eco","ritmo","nube","sol","melodia","aurora","sonido"]; const guestName = "sonora-guest-" + guestWords[Math.floor(Math.random()*guestWords.length)] + "-" + String(Math.floor(100000 + Math.random() * 900000)); try { await user.updateProfile({ displayName: guestName }); } catch (error) { console.warn("No se pudo guardar el nombre del invitado:", error); } }
        if (user) { try { await db.collection("users").doc(user.uid).collection("sonora").doc("profile").set({ displayName: user.displayName || user.email || "Usuario Sonora", isAnonymous: !!user.isAnonymous, updatedAt: window.firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }); } catch (error) { console.warn("No se pudo guardar el perfil Sonora:", error); } }
        window.dispatchEvent(new CustomEvent("sonora:auth-state", { detail: user ? {
          uid: user.uid, displayName: user.displayName, email: user.email, photoURL: user.photoURL, isAnonymous: user.isAnonymous
        } : null }));
        if (!user) return;
        try {
          const snapshot = await db.collection("users").doc(user.uid).collection("sonora").doc("data").get();
          const cloudPlaylists = snapshot.exists && Array.isArray(snapshot.data().playlists) ? snapshot.data().playlists : null;
          cloudReady = true;
          if (cloudPlaylists) {
            window.dispatchEvent(new CustomEvent("sonora:cloud-playlists", { detail: cloudPlaylists }));
          } else {
            const local = JSON.parse(localStorage.getItem("sonora-playlists") || "[]");
            await savePlaylists(local);
          }
        } catch (error) {
          console.error("Sonora Firestore load:", error);
          window.dispatchEvent(new CustomEvent("sonora:cloud-error", { detail: error.message }));
        }
      });
    } catch (error) {
      console.error("Sonora Firebase initialization:", error);
      window.dispatchEvent(new CustomEvent("sonora:firebase-error", { detail: error.message }));
      const button = document.getElementById("account-button");
      if (button) button.title = "Firebase no está configurado: " + error.message;
    }
  }

  function ensureAuth() {
    if (!auth) throw new Error("Firebase no está disponible. Comprueba las variables de entorno y el despliegue.");
    return auth;
  }

  function oauthProvider(providerId) {
    const firebaseAuth = window.firebase.auth;
    if (providerId === "google") {
      const provider = new firebaseAuth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      return provider;
    }
    if (providerId === "github") return new firebaseAuth.GithubAuthProvider();
    const oauthIds = { microsoft: "microsoft.com" };
    if (oauthIds[providerId]) return new firebaseAuth.OAuthProvider(oauthIds[providerId]);
    throw new Error("Proveedor no disponible en esta versión.");
  }

  async function signIn(providerId) {
    await ensureAuth().signInWithPopup(oauthProvider(providerId));
    document.getElementById("account-dialog")?.close();
  }

  async function signInEmail(email, password, createAccount) {
    const service = ensureAuth();
    if (createAccount) await service.createUserWithEmailAndPassword(email, password);
    else await service.signInWithEmailAndPassword(email, password);
    document.getElementById("account-dialog")?.close();
  }

  async function signInGuest() {
    await ensureAuth().signInAnonymously();
    document.getElementById("account-dialog")?.close();
  }

  async function signOut() {
    if (auth) await auth.signOut();
  }

  async function savePlaylists(playlists) {
    if (!currentUser || !db || !cloudReady) return false;
    const safePlaylists = playlists.map((playlist) => ({
      id: String(playlist.id),
      name: String(playlist.name || "Mi playlist").slice(0, 60),
      trackIds: Array.isArray(playlist.trackIds) ? playlist.trackIds.map((item) => ({
        id: String(item.id || ""),
        type: String(item.type || "local"),
        name: String(item.name || "Canción").slice(0, 160),
        artist: String(item.artist || "").slice(0, 120),
        videoId: item.videoId || null,
        embedUrl: item.embedUrl || null
      })) : []
    }));
    await db.collection("users").doc(currentUser.uid).collection("sonora").doc("data").set({
      playlists: safePlaylists,
      updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    return true;
  }

  async function getCatalog() {
    if (!db) throw new Error("Firebase no está inicializado.");
    const snapshot = await db.collection("catalog").where("published", "==", true).limit(100).get();
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  }

  window.sonoraCloud = { signIn, signInEmail, signInGuest, signOut, savePlaylists, getCatalog };
  initialize();
})();