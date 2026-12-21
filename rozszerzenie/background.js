const FILTR = { urls: ["http://*/*", "https://*/*"] };
const klucz = (tabId) => `tab_${tabId}`;

// Zapisy idą po kolei, żeby równoległe żądania nie nadpisywały sobie listy.
let kolejka = Promise.resolve();
const poKolei = (fn) => (kolejka = kolejka.then(fn).catch(console.error));

async function ustawLicznik(tabId, n) {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: "#1f7a4d" });
    await chrome.action.setBadgeText({ tabId, text: n ? String(n) : "" });
  } catch { /* karta już zamknięta */ }
}

// Nowa strona = nowa lista.
chrome.webRequest.onBeforeRequest.addListener((d) => {
  if (d.tabId < 0) return;
  poKolei(async () => {
    await chrome.storage.session.remove(klucz(d.tabId));
    await ustawLicznik(d.tabId, 0);
  });
}, { ...FILTR, types: ["main_frame"] });

chrome.webRequest.onResponseStarted.addListener((d) => {
  if (d.tabId < 0 || d.statusCode >= 400) return;
  const h = Object.fromEntries((d.responseHeaders || []).map((x) => [x.name.toLowerCase(), x.value || ""]));
  const sciezka = new URL(d.url).pathname.toLowerCase();
  if (/\.(m4s|ts|m3u8|mpd)$/.test(sciezka)) return; // kawałki strumienia, nie cały film
  const typ = (h["content-type"] || "").toLowerCase();
  if (!typ.startsWith("video/mp4") && !(sciezka.endsWith(".mp4") && !typ.startsWith("text/"))) return;

  const zakres = /\/(\d+)\s*$/.exec(h["content-range"] || "");
  const rozmiar = Number(zakres ? zakres[1] : h["content-length"]) || 0;
  poKolei(async () => {
    const k = klucz(d.tabId);
    const lista = (await chrome.storage.session.get(k))[k] || [];
    const jest = lista.find((f) => f.url === d.url);
    if (jest) jest.rozmiar = Math.max(jest.rozmiar, rozmiar);
    else lista.push({ url: d.url, rozmiar, frameId: d.frameId });
    await chrome.storage.session.set({ [k]: lista });
    await ustawLicznik(d.tabId, lista.length);
  });
}, FILTR, ["responseHeaders"]);

chrome.tabs.onRemoved.addListener((id) => poKolei(() => chrome.storage.session.remove(klucz(id))));

// Działa wewnątrz strony, więc serwer widzi właściwe ciasteczka i adres strony (Referer).
async function pobierzWStronie(url, nazwa) {
  try {
    const r = await fetch(url, { credentials: "include" })
      .catch(() => fetch(url)); // część serwerów CDN odrzuca żądania z ciasteczkami
    if (!r.ok) return `serwer odpowiedział kodem ${r.status}`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = nazwa;
    document.documentElement.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return "";
  } catch {
    return "strona blokuje pobieranie";
  }
}

const status = (url, tekst, blad = false) =>
  chrome.storage.session.set({ status: { url, tekst, blad, czas: Date.now() } });

async function metodaZapasowa(z) {
  await status(z.url, "Serwer odmówił, próbuję przez stronę…");
  try {
    const [w] = await chrome.scripting.executeScript({
      target: { tabId: z.tabId, frameIds: [z.frameId || 0] },
      func: pobierzWStronie,
      args: [z.url, z.nazwa]
    });
    if (w.result) await status(z.url, `Nie udało się: ${w.result}.`, true);
    else await status(z.url, "Pobrano ✓");
  } catch {
    await status(z.url, "Nie udało się pobrać filmu.", true);
  }
}

chrome.runtime.onMessage.addListener((m, _s, odpowiedz) => {
  if (m.typ !== "pobierz") return;
  (async () => {
    await status(m.url, "Pobieram…");
    try {
      const id = await chrome.downloads.download({ url: m.url, filename: m.nazwa, conflictAction: "uniquify" });
      await chrome.storage.session.set({ [`dl_${id}`]: m });
      const [p] = await chrome.downloads.search({ id }); // mogło skończyć się przed zapisem
      if (p && p.state !== "in_progress") await zakonczono(id, p.state, p.error);
    } catch {
      await metodaZapasowa(m);
    }
    odpowiedz({});
  })();
  return true;
});

const obsluzone = new Set();
async function zakonczono(id, stan, blad) {
  const k = `dl_${id}`;
  const z = (await chrome.storage.session.get(k))[k];
  if (!z || obsluzone.has(id)) return;
  obsluzone.add(id);
  await chrome.storage.session.remove(k);
  if (stan === "complete") return status(z.url, "Pobrano ✓");
  if (blad === "USER_CANCELED") return status(z.url, "Anulowano.");
  if (/^SERVER_/.test(blad || "")) return metodaZapasowa(z);
  return status(z.url, `Pobieranie przerwane (${blad || "nieznany błąd"}).`, true);
}

chrome.downloads.onChanged.addListener((d) => {
  if (d.state && d.state.current !== "in_progress") zakonczono(d.id, d.state.current, d.error && d.error.current);
});
