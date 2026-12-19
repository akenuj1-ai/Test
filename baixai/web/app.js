// Baixaí — interface do app (PWA)

const $ = (sel) => document.querySelector(sel);
const els = {
  form: $("#form"), url: $("#url"), go: $("#btn-go"), paste: $("#btn-paste"), clear: $("#btn-clear"),
  hero: $("#hero"), loading: $("#loading"), result: $("#result"), progress: $("#progress"),
  thumb: $("#r-thumb"), site: $("#r-site"), dur: $("#r-dur"), title: $("#r-title"), uploader: $("#r-uploader"),
  entries: $("#r-entries"), entryRow: $("#r-entry-row"), count: $("#r-count"),
  qualities: $("#r-qualities"), ios: $("#ios-compat"), download: $("#btn-download"),
  ringWrap: $(".ring-wrap"), ringBar: $("#ring-bar"), pct: $("#p-pct"), msg: $("#p-msg"), stats: $("#p-stats"),
  pTitle: $("#p-title"), doneArea: $("#done-area"), preview: $("#preview"), share: $("#btn-share"),
  file: $("#btn-file"), shareHint: $("#share-hint"), cancel: $("#btn-cancel"), again: $("#btn-again"),
  history: $("#history"), historyList: $("#history-list"), clearHistory: $("#btn-clear-history"),
  settingsBtn: $("#btn-settings"), settings: $("#settings"), setKey: $("#set-key"), serverInfo: $("#server-info"),
  toast: $("#toast"),
};

const RING = 2 * Math.PI * 52;
const SHARE_LIMIT = 450 * 1024 * 1024; // acima disso o Safari pode ficar sem memória

const state = {
  info: null,
  quality: null,
  item: null,
  job: null,
  poll: null,
  sharedFile: null,
  status: null,
};

// ---------------------------------------------------------------- utilidades

const store = {
  get key() { return localStorage.getItem("baixai:key") || ""; },
  set key(v) { v ? localStorage.setItem("baixai:key", v) : localStorage.removeItem("baixai:key"); },
  get ios() { return localStorage.getItem("baixai:ios") !== "0"; },
  set ios(v) { localStorage.setItem("baixai:ios", v ? "1" : "0"); },
  get history() { try { return JSON.parse(localStorage.getItem("baixai:history")) || []; } catch { return []; } },
  set history(v) { localStorage.setItem("baixai:history", JSON.stringify(v.slice(0, 12))); },
};

async function api(path, opts = {}) {
  const headers = { ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(store.key ? { "X-Baixai-Key": store.key } : {}) };
  let res;
  try {
    res = await fetch(path, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new Error("Sem conexão com o servidor. Ele está ligado?");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    openSettings("Digite a senha do servidor.");
    throw new Error(data.detail || "Senha do servidor incorreta.");
  }
  if (!res.ok) {
    const detail = Array.isArray(data.detail) ? "Pedido inválido." : data.detail;
    throw new Error(detail || `Erro ${res.status}`);
  }
  return data;
}

function fileUrl(id, inline = false) {
  const p = new URLSearchParams();
  if (inline) p.set("inline", "1");
  if (store.key) p.set("key", store.key);
  const q = p.toString();
  return `/api/jobs/${id}/file${q ? "?" + q : ""}`;
}

const fmtBytes = (n) => {
  if (!n && n !== 0) return "";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`;
};
const fmtDur = (s) => {
  if (!s) return "";
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};
const fmtEta = (s) => (s == null ? "" : s < 60 ? `${Math.ceil(s)}s` : `${Math.floor(s / 60)}min ${Math.round(s % 60)}s`);
const SITE_NAMES = { Youtube: "YouTube", YoutubeTab: "YouTube", Twitter: "X", TikTok: "TikTok", Instagram: "Instagram", Facebook: "Facebook", Reddit: "Reddit", Vimeo: "Vimeo", Twitch: "Twitch", TwitchVod: "Twitch", TwitchClips: "Twitch", ArchiveOrg: "Archive.org", Generic: "Web" };
const siteName = (s) => SITE_NAMES[s] || (s || "Web").replace(/(IE)?$/, "");

let toastTimer;
function toast(text, kind = "error") {
  els.toast.textContent = text;
  els.toast.className = `toast show ${kind === "info" ? "info" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), kind === "info" ? 2600 : 5200);
}

const haptic = () => navigator.vibrate?.(10);

function show(section) {
  for (const s of ["loading", "result", "progress"]) els[s].hidden = s !== section;
  els.hero.hidden = section === "progress";
}

// ---------------------------------------------------------------- entrada

function extractUrl(text) {
  const m = (text || "").match(/https?:\/\/[^\s<>"]+/i);
  return m ? m[0].replace(/[).,;!?'"»”]+$/, "") : (text || "").trim();
}

function syncClear() { els.clear.hidden = !els.url.value; }
els.url.addEventListener("input", syncClear);
els.clear.addEventListener("click", () => { els.url.value = ""; syncClear(); els.url.focus(); });

els.url.addEventListener("paste", () => {
  setTimeout(() => {
    els.url.value = extractUrl(els.url.value);
    syncClear();
    if (/^https?:\/\//i.test(els.url.value)) analyze();
  }, 0);
});

els.paste.addEventListener("click", async () => {
  haptic();
  if (!navigator.clipboard?.readText) {
    els.url.focus();
    toast("Toque e segure no campo e escolha “Colar”.", "info");
    return;
  }
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return toast("A área de transferência está vazia.", "info");
    els.url.value = extractUrl(text);
    syncClear();
    analyze();
  } catch {
    els.url.focus();
    toast("Toque e segure no campo e escolha “Colar”.", "info");
  }
});

els.form.addEventListener("submit", (e) => { e.preventDefault(); analyze(); });

// ---------------------------------------------------------------- análise

async function analyze() {
  const url = extractUrl(els.url.value);
  if (!url) { els.url.focus(); return; }
  els.url.blur();
  els.go.classList.add("busy");
  els.go.disabled = true;
  show("loading");
  try {
    const info = await api("/api/analyze", { method: "POST", body: { url } });
    renderInfo(info);
    show("result");
    els.result.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    show(null);
    toast(err.message);
  } finally {
    els.go.classList.remove("busy");
    els.go.disabled = false;
  }
}

function renderInfo(info) {
  state.info = info;
  state.item = info.entries ? 1 : null;

  els.thumb.removeAttribute("data-vertical");
  els.thumb.src = info.thumbnail || "icons/icon-512.png";
  els.thumb.onload = () => { if (els.thumb.naturalHeight > els.thumb.naturalWidth) els.thumb.dataset.vertical = ""; };
  els.thumb.onerror = () => { els.thumb.src = "icons/icon-512.png"; };
  els.site.textContent = siteName(info.site);
  els.dur.textContent = fmtDur(info.duration);
  els.dur.hidden = !info.duration;
  els.title.textContent = info.title;
  els.uploader.textContent = info.uploader || "";
  els.uploader.hidden = !info.uploader;

  // vários vídeos no mesmo post
  els.entries.hidden = !info.entries;
  els.entryRow.replaceChildren();
  if (info.entries) {
    els.count.textContent = info.entries.length;
    for (const e of info.entries) {
      const b = document.createElement("button");
      b.className = "entry";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(e.index === state.item));
      const img = document.createElement("img");
      img.src = e.thumbnail || info.thumbnail || "icons/icon-192.png";
      img.referrerPolicy = "no-referrer";
      img.alt = "";
      const n = document.createElement("span");
      n.textContent = e.index;
      b.append(img, n);
      b.addEventListener("click", () => {
        state.item = e.index;
        haptic();
        for (const x of els.entryRow.children) x.setAttribute("aria-checked", String(x === b));
      });
      els.entryRow.append(b);
    }
  }

  // qualidades
  els.qualities.replaceChildren();
  const video = info.qualities.filter((q) => q.id !== "audio");
  const def = video.find((q) => q.height && q.height <= 1080) || video[0] || info.qualities[0];
  state.quality = def?.id;
  for (const q of info.qualities) {
    const b = document.createElement("button");
    b.className = "q";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(q.id === state.quality));
    b.dataset.id = q.id;
    b.innerHTML = `<b></b><small></small><span class="size"></span>`;
    b.querySelector("b").textContent = q.label;
    b.querySelector("small").textContent = q.detail;
    b.querySelector(".size").textContent = q.size ? `~${fmtBytes(q.size)}` : "";
    if (q.needs_convert) {
      const c = document.createElement("span");
      c.className = "badge conv";
      c.textContent = "CONVERTE";
      c.title = "Precisa converter para salvar no iPhone (mais lento)";
      c.dataset.conv = "";
      b.append(c);
    } else if (q.badge) {
      const c = document.createElement("span");
      c.className = "badge";
      c.textContent = q.badge;
      b.append(c);
    }
    b.addEventListener("click", () => {
      state.quality = q.id;
      haptic();
      for (const x of els.qualities.children) x.setAttribute("aria-checked", String(x === b));
    });
    els.qualities.append(b);
  }
  syncConvBadges();
}

function syncConvBadges() {
  for (const b of els.qualities.querySelectorAll("[data-conv]")) b.hidden = !els.ios.checked;
}

els.ios.checked = store.ios;
els.ios.addEventListener("change", () => { store.ios = els.ios.checked; syncConvBadges(); haptic(); });

// ---------------------------------------------------------------- download

els.download.addEventListener("click", startDownload);

async function startDownload() {
  if (!state.info || !state.quality) return;
  haptic();
  els.download.classList.add("busy");
  try {
    const job = await api("/api/jobs", {
      method: "POST",
      body: { url: state.info.url, quality: state.quality, ios_compat: els.ios.checked, item: state.item },
    });
    state.job = job;
    resetProgress();
    show("progress");
    window.scrollTo({ top: 0, behavior: "smooth" });
    pollJob();
  } catch (err) {
    toast(err.message);
  } finally {
    els.download.classList.remove("busy");
  }
}

function resetProgress() {
  els.progress.classList.remove("is-done", "is-error");
  els.doneArea.hidden = true;
  els.cancel.hidden = false;
  els.again.hidden = true;
  els.preview.removeAttribute("src");
  els.preview.load();
  state.sharedFile = null;
  setRing(0, true);
  els.msg.textContent = "Preparando…";
  els.stats.textContent = "";
  els.pTitle.textContent = state.info?.title || "";
}

function setRing(frac, indeterminate = false) {
  els.ringWrap.classList.toggle("indeterminate", indeterminate);
  els.ringBar.style.strokeDashoffset = String(RING * (1 - Math.max(0, Math.min(1, frac))));
  els.pct.textContent = indeterminate ? "" : `${Math.floor(frac * 100)}%`;
}

function pollJob() {
  clearTimeout(state.poll);
  const tick = async () => {
    if (!state.job) return;
    try {
      const j = await api(`/api/jobs/${state.job.id}`);
      state.job = j;
      renderJob(j);
      if (j.status === "done" || j.status === "error") return;
    } catch (err) {
      els.msg.textContent = "Reconectando…";
    }
    state.poll = setTimeout(tick, document.hidden ? 2000 : 600);
  };
  tick();
}

function renderJob(j) {
  if (j.title) els.pTitle.textContent = j.title;
  if (j.status === "error") {
    els.progress.classList.add("is-error");
    setRing(1);
    els.pct.textContent = "!";
    els.msg.textContent = "Não deu certo";
    els.stats.textContent = j.error || "";
    els.cancel.hidden = true;
    els.again.hidden = false;
    return;
  }
  if (j.status === "done") return onDone(j);

  const indeterminate = j.status === "queued" || (j.progress === 0 && !j.total);
  setRing(j.progress, indeterminate);
  els.msg.textContent = j.message;
  const parts = [];
  if (j.total) parts.push(`${fmtBytes(j.downloaded)} de ${fmtBytes(j.total)}`);
  else if (j.downloaded) parts.push(fmtBytes(j.downloaded));
  if (j.speed) parts.push(`${fmtBytes(j.speed)}/s`);
  if (j.eta) parts.push(`falta ${fmtEta(j.eta)}`);
  els.stats.textContent = parts.join(" · ");
}

async function onDone(j) {
  els.progress.classList.add("is-done");
  setRing(1);
  els.msg.textContent = "Pronto!";
  els.stats.textContent = [fmtBytes(j.filesize), j.filename?.split(".").pop()?.toUpperCase()].filter(Boolean).join(" · ");
  els.cancel.hidden = true;
  els.again.hidden = false;
  els.doneArea.hidden = false;
  navigator.vibrate?.([15, 60, 15]);

  const isAudio = j.mime.startsWith("audio/");
  els.preview.hidden = false;
  els.preview.src = fileUrl(j.id, true);
  els.file.href = fileUrl(j.id);
  els.file.setAttribute("download", j.filename || "");

  addHistory(j);

  // "Salvar no Fotos" usa a folha de compartilhamento do iOS, que precisa do arquivo
  // já em memória no momento do toque — então baixamos para o celular agora.
  const canShareFiles = !!navigator.canShare && window.isSecureContext;
  els.share.querySelector(".label").textContent = isAudio ? "Compartilhar áudio" : "Salvar no Fotos";
  if (!canShareFiles || (j.filesize && j.filesize > SHARE_LIMIT)) {
    els.share.hidden = true;
    const viaFiles = "use “Salvar em Arquivos” e depois, no app Arquivos, Compartilhar → Salvar Vídeo.";
    els.shareHint.textContent = !window.isSecureContext
      ? `Dica: abra o Baixaí pelo link HTTPS para salvar direto no Fotos. Por aqui, ${viaFiles}`
      : canShareFiles ? `Arquivo grande: ${viaFiles}` : `Para pôr no Fotos, ${viaFiles}`;
    return;
  }
  els.share.hidden = false;
  els.shareHint.textContent = isAudio ? "" : "No menu que abrir, toque em “Salvar Vídeo”.";
  els.share.classList.add("busy");
  els.share.disabled = true;
  try {
    const res = await fetch(fileUrl(j.id));
    if (!res.ok) throw new Error();
    const blob = await res.blob();
    if (state.job?.id !== j.id) return;
    const file = new File([blob], j.filename || "video.mp4", { type: j.mime });
    if (!navigator.canShare({ files: [file] })) throw new Error();
    state.sharedFile = file;
  } catch {
    els.share.hidden = true;
    els.shareHint.textContent = "Use “Salvar em Arquivos” e depois Compartilhar → Salvar Vídeo.";
  } finally {
    els.share.classList.remove("busy");
    els.share.disabled = false;
  }
}

els.share.addEventListener("click", async () => {
  if (!state.sharedFile) return;
  haptic();
  try {
    await navigator.share({ files: [state.sharedFile] });
  } catch (err) {
    if (err?.name !== "AbortError") toast("Não foi possível abrir o compartilhamento. Use “Salvar em Arquivos”.");
  }
});

els.cancel.addEventListener("click", async () => {
  if (!state.job) return;
  haptic();
  try { await api(`/api/jobs/${state.job.id}`, { method: "DELETE" }); } catch { /* ignora */ }
  clearTimeout(state.poll);
  state.job = null;
  show("result");
});

els.again.addEventListener("click", () => {
  clearTimeout(state.poll);
  state.job = null;
  state.sharedFile = null;
  els.preview.removeAttribute("src");
  els.preview.load();
  els.url.value = "";
  syncClear();
  show(null);
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// ---------------------------------------------------------------- histórico

function addHistory(j) {
  const info = state.info || {};
  const q = info.qualities?.find((x) => x.id === state.quality);
  const list = store.history.filter((h) => !(h.url === info.url && h.quality === state.quality));
  list.unshift({
    url: info.url, title: j.title || info.title, thumb: info.thumbnail, site: siteName(info.site),
    quality: state.quality, qlabel: q?.label || "", at: Date.now(),
  });
  store.history = list;
  renderHistory();
}

function renderHistory() {
  const list = store.history;
  els.history.hidden = !list.length;
  els.historyList.replaceChildren();
  for (const h of list) {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.className = "h-item";
    const img = document.createElement("img");
    img.src = h.thumb || "icons/icon-192.png";
    img.referrerPolicy = "no-referrer";
    img.alt = "";
    img.onerror = () => { img.src = "icons/icon-192.png"; };
    const d = document.createElement("div");
    const t = document.createElement("b");
    t.textContent = h.title;
    const s = document.createElement("small");
    s.textContent = [h.site, h.qlabel, timeAgo(h.at)].filter(Boolean).join(" · ");
    d.append(t, s);
    b.append(img, d);
    b.addEventListener("click", () => {
      els.url.value = h.url;
      syncClear();
      window.scrollTo({ top: 0, behavior: "smooth" });
      analyze();
    });
    li.append(b);
    els.historyList.append(li);
  }
}

function timeAgo(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} d`;
}

els.clearHistory.addEventListener("click", () => { store.history = []; renderHistory(); });

// ---------------------------------------------------------------- configurações

async function refreshServerInfo() {
  try {
    const s = await fetch("/api/status").then((r) => r.json());
    state.status = s;
    els.serverInfo.innerHTML = `<span class="dot"></span>Servidor online · yt-dlp ${s.yt_dlp}${s.ffmpeg ? " · ffmpeg ok" : " · <b>sem ffmpeg</b>"}${s.password_required ? " · protegido por senha" : ""}`;
    return s;
  } catch {
    els.serverInfo.innerHTML = `<span class="dot bad"></span>Servidor fora do ar.`;
    return null;
  }
}

function openSettings(message) {
  els.setKey.value = store.key;
  refreshServerInfo();
  if (!els.settings.open) els.settings.showModal();
  if (message) setTimeout(() => { toast(message, "info"); els.setKey.focus(); }, 300);
}

els.settingsBtn.addEventListener("click", () => openSettings());
els.settings.addEventListener("close", async () => {
  if (els.settings.returnValue !== "save") return;
  store.key = els.setKey.value.trim();
  if (state.status?.password_required) {
    try { await api("/api/auth", { method: "POST" }); toast("Senha salva!", "info"); } catch { /* já avisou */ }
  }
});
els.settings.addEventListener("click", (e) => { if (e.target === els.settings) els.settings.close(); });

// ---------------------------------------------------------------- início

function readIncoming() {
  // #key=SENHA (vem do QR code) e ?url=LINK (atalho do iOS / compartilhamento)
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("key")) store.key = hash.get("key");
  const params = new URLSearchParams(location.search);
  const incoming = params.get("url") || params.get("text") || params.get("link");
  if (hash.toString() || incoming) history.replaceState(null, "", location.pathname);
  return incoming ? extractUrl(incoming) : null;
}

(async function init() {
  const incoming = readIncoming();
  renderHistory();
  syncClear();
  const s = await refreshServerInfo();
  if (s?.password_required && !store.key) openSettings("Este servidor tem senha. Digite-a para continuar.");
  if (incoming) { els.url.value = incoming; syncClear(); analyze(); }
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
