const $ = (id) => document.getElementById(id);
let karta;

const rozmiar = (b) => !b ? "rozmiar nieznany"
  : b >= 1e9 ? `${(b / 1e9).toFixed(2).replace(".", ",")} GB`
  : b >= 1e6 ? `${(b / 1e6).toFixed(1).replace(".", ",")} MB`
  : `${Math.max(1, Math.round(b / 1e3))} KB`;

function nazwaPliku() {
  const n = $("nazwa").value
    .replace(/\.mp4$/i, "")
    .replace(/[\\/:*?"<>|~%\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ")
    .replace(/\s+/g, " ").trim()
    .slice(0, 120)
    .replace(/^[.\s]+|[.\s]+$/g, "");
  return `${n || "film"}.mp4`;
}

function pokazStatus(s) {
  $("status").textContent = s ? s.tekst : "";
  $("status").className = s && s.blad ? "blad" : "";
}

const pobierz = (url, frameId = 0) =>
  chrome.runtime.sendMessage({ typ: "pobierz", url, frameId, tabId: karta.id, nazwa: nazwaPliku() });

function przycisk(tekst, klasa, akcja) {
  const b = document.createElement("button");
  b.textContent = tekst;
  b.className = klasa;
  b.onclick = () => akcja(b);
  return b;
}

function rysuj(filmy) {
  const lista = $("lista");
  lista.replaceChildren();
  if (!filmy.length) {
    const p = document.createElement("div");
    p.className = "pusto";
    p.textContent = "Nie widzę jeszcze filmu. Włącz odtwarzanie na stronie. Jeśli to nie pomoże, odśwież ją (F5).";
    lista.append(p);
    return;
  }
  for (const f of [...filmy].sort((a, b) => b.rozmiar - a.rozmiar)) {
    const el = document.createElement("div");
    el.className = "film";
    const a = document.createElement("div");
    a.className = "adres";
    a.textContent = new URL(f.url).pathname.split("/").pop() || f.url;
    a.title = f.url;
    const r = document.createElement("div");
    r.className = "rozmiar";
    r.textContent = `${rozmiar(f.rozmiar)} · ${new URL(f.url).hostname}`;
    const rz = document.createElement("div");
    rz.className = "rzad";
    rz.append(
      przycisk("Pobierz", "", () => pobierz(f.url, f.frameId)),
      przycisk("Kopiuj link", "drugi", async (b) => {
        await navigator.clipboard.writeText(f.url);
        b.textContent = "Skopiowano";
      })
    );
    el.append(a, r, rz);
    lista.append(el);
  }
}

// Filmy wczytane, zanim rozszerzenie zaczęło nasłuchiwać.
function znajdzNaStronie() {
  const s = new Set();
  for (const v of document.querySelectorAll("video, video source")) s.add(v.currentSrc || v.src);
  for (const e of performance.getEntriesByType("resource")) s.add(e.name);
  return [...s].filter((u) => {
    try { const x = new URL(u); return /^https?:$/.test(x.protocol) && /\.mp4$/i.test(x.pathname); }
    catch { return false; }
  });
}

async function wczytaj() {
  const k = `tab_${karta.id}`;
  const filmy = (await chrome.storage.session.get(k))[k] || [];
  try {
    const ramki = await chrome.scripting.executeScript({ target: { tabId: karta.id, allFrames: true }, func: znajdzNaStronie });
    for (const r of ramki) for (const url of r.result || [])
      if (!filmy.some((f) => f.url === url)) filmy.push({ url, rozmiar: 0, frameId: r.frameId });
  } catch { /* strony systemowe przeglądarki są niedostępne */ }
  rysuj(filmy);
}

$("zlinku").onclick = () => {
  const l = $("link").value.trim();
  if (!/^https?:\/\/\S+$/i.test(l)) return pokazStatus({ tekst: "Wklej pełny link zaczynający się od https://", blad: true });
  pobierz(l);
};
$("link").onkeydown = (e) => { if (e.key === "Enter") $("zlinku").click(); };

chrome.storage.session.onChanged.addListener((z) => {
  if (z.status) pokazStatus(z.status.newValue);
  if (karta && z[`tab_${karta.id}`]) wczytaj();
});

(async () => {
  [karta] = await chrome.tabs.query({ active: true, currentWindow: true });
  $("nazwa").value = (karta.title || "film").trim();
  await wczytaj();
  const { status } = await chrome.storage.session.get("status");
  if (status && Date.now() - status.czas < 60000) pokazStatus(status);
})();
