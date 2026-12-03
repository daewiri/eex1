(function () {
  "use strict";

  const DATA = window.GIMHAE_DATA;
  const STORAGE_KEYS = {
    lang: "gimhae_lang_v1",
    trip: "gimhae_trip_v1"
  };

  const DEFAULT_RATES = {
    USD: 1400,
    JPY: 9.2,
    CNY: 195,
    EUR: 1500,
    TWD: 43
  };

  const CURRENCY_SYMBOLS = {
    USD: "$",
    JPY: "¥",
    CNY: "¥",
    EUR: "€",
    TWD: "NT$"
  };

  const state = {
    lang: localStorage.getItem(STORAGE_KEYS.lang) || "en",
    category: "all",
    search: "",
    phraseCategory: "all",
    selectedStation: "airport",
    trip: loadTrip(),
    currentTaxiText: ""
  };

  function loadTrip() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.trip);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveTrip() {
    try {
      localStorage.setItem(STORAGE_KEYS.trip, JSON.stringify(state.trip));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function t(key) {
    const dict = DATA.i18n[state.lang] || DATA.i18n.en;
    return dict[key] || DATA.i18n.en[key] || key;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 2400);
  }

  function speakKorean(text) {
    if (!("speechSynthesis" in window)) {
      showToast("Speech synthesis is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "ko-KR";
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  }

  function applyTranslations() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key === "navItinerary") {
        const count = state.trip.length;
        el.innerHTML = `${escapeHtml(t(key))} <span id="navTripCount" class="badge-pill">${count}</span>`;
      } else {
        el.textContent = t(key);
      }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      el.setAttribute("placeholder", t(key));
    });
  }

  function renderPlaces() {
    const grid = document.getElementById("placesGrid");
    const q = state.search.trim().toLowerCase();

    const filtered = DATA.places.filter((p) => {
      const matchCat = state.category === "all" || p.category === state.category;
      if (!matchCat) return false;
      if (!q) return true;
      const haystack = [
        p.name.en,
        p.name.ko,
        p.name.ja,
        p.name.zh,
        p.koName,
        p.romanization,
        p.transit,
        p.desc[state.lang] || p.desc.en
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column: 1 / -1;"><p>${escapeHtml(t("noResults"))}</p></div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((place) => {
        const inTrip = state.trip.includes(place.id);
        const title = place.name[state.lang] || place.name.en;
        const desc = place.desc[state.lang] || place.desc.en;
        return `
          <article class="card place-card">
            <div class="place-banner banner-${escapeHtml(place.category)}">
              <span class="place-emoji" aria-hidden="true">${place.emoji}</span>
              <span class="place-cat-tag">${escapeHtml(place.category)}</span>
            </div>
            <div class="place-body">
              <h3 class="place-title">${escapeHtml(title)}</h3>
              <p class="place-ko">${escapeHtml(place.koName)} · ${escapeHtml(place.romanization)}</p>
              <p class="place-desc">${escapeHtml(desc)}</p>
              <div class="place-meta">
                <div><span>🚈</span><span>${escapeHtml(place.transit)}</span></div>
                <div><span>🕒</span><span>${escapeHtml(place.hours)}</span></div>
                <div><span>🎟️</span><span>${escapeHtml(place.fee)} · ~${place.durationHours}h</span></div>
              </div>
              <div class="place-actions">
                <button type="button" class="btn btn-sm ${inTrip ? "btn-secondary" : "btn-primary"}" data-toggle-trip="${escapeHtml(place.id)}">
                  ${escapeHtml(inTrip ? t("btnAddedTrip") : t("btnAddTrip"))}
                </button>
                <button type="button" class="btn btn-sm btn-ghost" data-open-taxi="${escapeHtml(place.id)}">
                  ${escapeHtml(t("btnTaxiCard"))}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderStations() {
    const track = document.getElementById("railStations");
    const detail = document.getElementById("railDetail");

    track.innerHTML = DATA.stations
      .map((st) => {
        const active = st.id === state.selectedStation ? "active" : "";
        return `
          <button type="button" class="station-btn ${active}" data-station-id="${escapeHtml(st.id)}" role="listitem">
            <strong>${escapeHtml(st.name)}</strong>
            <small>${escapeHtml(st.ko)}</small>
            <small>${escapeHtml(st.timeFromAirport)}</small>
          </button>
        `;
      })
      .join("");

    const current = DATA.stations.find((s) => s.id === state.selectedStation) || DATA.stations[0];
    detail.innerHTML = `
      <div>
        <h3>${escapeHtml(current.name)} (${escapeHtml(current.ko)})</h3>
        <p>${escapeHtml(current.tip)}</p>
      </div>
      <div class="rail-badges">
        <span class="rail-badge">⏱️ ${escapeHtml(current.timeFromAirport)}</span>
        <span class="rail-badge">💳 ${escapeHtml(current.fare)}</span>
        ${current.highlights.map((h) => `<span class="rail-badge">📍 ${escapeHtml(h)}</span>`).join("")}
      </div>
    `;
  }

  function renderItinerary() {
    const list = document.getElementById("itineraryList");
    const empty = document.getElementById("itineraryEmpty");
    const stats = document.getElementById("itineraryStats");
    const navBadge = document.getElementById("navTripCount");

    const items = state.trip
      .map((id) => DATA.places.find((p) => p.id === id))
      .filter(Boolean);

    if (navBadge) {
      navBadge.textContent = String(items.length);
    }

    const totalHours = items.reduce((sum, p) => sum + (p.durationHours || 1), 0);
    stats.textContent = `${items.length} places · ~${totalHours.toFixed(1).replace(/\.0$/, "")} hrs`;

    if (items.length === 0) {
      list.innerHTML = "";
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    list.innerHTML = items
      .map((place, idx) => {
        const title = place.name[state.lang] || place.name.en;
        return `
          <li class="itinerary-item">
            <div class="itinerary-item-info">
              <span class="step-num">${idx + 1}</span>
              <div>
                <strong>${place.emoji} ${escapeHtml(title)}</strong>
                <div style="font-size: 0.84rem; color: var(--text-muted);">
                  ${escapeHtml(place.koName)} · ${escapeHtml(place.transit)} · ~${place.durationHours}h
                </div>
              </div>
            </div>
            <div class="itinerary-item-controls">
              <button type="button" class="btn btn-ghost btn-sm" data-open-taxi="${escapeHtml(place.id)}" title="Taxi Card">🚕</button>
              <button type="button" class="btn btn-ghost btn-sm" data-move-up="${idx}" ${idx === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
              <button type="button" class="btn btn-ghost btn-sm" data-move-down="${idx}" ${idx === items.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
              <button type="button" class="btn btn-ghost btn-sm" data-remove-trip="${escapeHtml(place.id)}" aria-label="Remove">✕</button>
            </div>
          </li>
        `;
      })
      .join("");
  }

  function renderPhrases() {
    const grid = document.getElementById("phrasesGrid");
    const filtered = DATA.phrases.filter(
      (ph) => state.phraseCategory === "all" || ph.category === state.phraseCategory
    );

    grid.innerHTML = filtered
      .map((ph) => {
        const meaning = ph.meaning[state.lang] || ph.meaning.en;
        return `
          <article class="card phrase-card">
            <div class="phrase-meaning">${escapeHtml(meaning)}</div>
            <div class="phrase-ko">${escapeHtml(ph.ko)}</div>
            <div class="phrase-roman">${escapeHtml(ph.roman)}</div>
            <div class="phrase-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-speak="${escapeHtml(ph.ko)}">🔊 ${escapeHtml(t("btnSpeak"))}</button>
              <button type="button" class="btn btn-ghost btn-sm" data-show-phrase="${escapeHtml(ph.id)}">⛶ Large</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = false;
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = true;
  }

  function openTaxiForPlace(placeId) {
    const place = DATA.places.find((p) => p.id === placeId);
    if (!place) return;

    const title = place.name[state.lang] || place.name.en;
    document.getElementById("taxiModalTitle").textContent = place.koName;
    document.getElementById("taxiModalSub").textContent = `${title} (${place.romanization})`;
    document.getElementById("taxiModalAddr").textContent = place.addressKo;
    document.getElementById("taxiModalNote").textContent = `🚈 ${place.transit}`;

    const naverUrl = `https://map.naver.com/v5/search/${encodeURIComponent(place.koName + " " + place.addressKo)}`;
    const googleUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.koName + " Gimhae")}`;

    const naverEl = document.getElementById("taxiNaverLink");
    const googleEl = document.getElementById("taxiGoogleLink");
    naverEl.href = naverUrl;
    googleEl.href = googleUrl;
    naverEl.hidden = false;
    googleEl.hidden = false;
    document.getElementById("taxiCopyBtn").hidden = false;

    state.currentTaxiText = `${place.koName}, ${place.addressKo}`;
    openModal("taxiModal");
  }

  function openLargePhrase(phraseId) {
    const ph = DATA.phrases.find((p) => p.id === phraseId);
    if (!ph) return;
    const meaning = ph.meaning[state.lang] || ph.meaning.en;

    document.getElementById("taxiModalTitle").textContent = ph.ko;
    document.getElementById("taxiModalSub").textContent = ph.roman;
    document.getElementById("taxiModalAddr").textContent = meaning;
    document.getElementById("taxiModalNote").textContent = "";

    document.getElementById("taxiNaverLink").hidden = true;
    document.getElementById("taxiGoogleLink").hidden = true;
    document.getElementById("taxiCopyBtn").hidden = true;

    state.currentTaxiText = ph.ko;
    openModal("taxiModal");
  }

  function updateCurrency() {
    const krw = parseFloat(document.getElementById("krwInput").value) || 0;
    const target = document.getElementById("targetCurrency").value;
    const rate = parseFloat(document.getElementById("rateInput").value) || 1;
    const converted = krw / rate;
    const sym = CURRENCY_SYMBOLS[target] || "";
    const decimals = target === "JPY" ? 0 : 2;
    document.getElementById("currencyResult").textContent = `≈ ${sym}${converted.toFixed(decimals)} ${target}`;
  }

  function bindEvents() {
    // Language selector
    const langSelect = document.getElementById("langSelect");
    langSelect.value = state.lang;
    langSelect.addEventListener("change", (e) => {
      state.lang = e.target.value;
      localStorage.setItem(STORAGE_KEYS.lang, state.lang);
      applyTranslations();
      renderPlaces();
      renderItinerary();
      renderPhrases();
    });

    // Category filter
    document.querySelector(".filter-bar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-category]");
      if (!btn) return;
      state.category = btn.getAttribute("data-category");
      document.querySelectorAll("[data-category]").forEach((el) => {
        const isActive = el === btn;
        el.classList.toggle("active", isActive);
        el.setAttribute("aria-selected", String(isActive));
      });
      renderPlaces();
    });

    // Search (Explore + Hero synced)
    const exploreSearchInput = document.getElementById("searchInput");
    const heroSearchInput = document.getElementById("heroSearchInput");
    const heroSearchForm = document.getElementById("heroSearchForm");
    const heroSearchResults = document.getElementById("heroSearchResults");

    function renderHeroSearchPreview(query) {
      const q = query.trim().toLowerCase();
      if (!q) {
        heroSearchResults.innerHTML = "";
        heroSearchResults.hidden = true;
        return;
      }
      const matches = DATA.places
        .filter((p) => {
          const hay = [
            p.name.en,
            p.name.ko,
            p.name.ja,
            p.name.zh,
            p.koName,
            p.romanization,
            p.transit,
            p.desc[state.lang] || p.desc.en
          ]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        })
        .slice(0, 5);

      if (matches.length === 0) {
        heroSearchResults.innerHTML = `<div class="hero-search-item"><span>${escapeHtml(t("noResults"))}</span></div>`;
      } else {
        heroSearchResults.innerHTML = matches
          .map((p) => {
            const title = p.name[state.lang] || p.name.en;
            return `
              <button type="button" class="hero-search-item" data-hero-pick="${escapeHtml(p.id)}">
                <span>${p.emoji} <strong>${escapeHtml(title)}</strong> <small style="color: var(--text-muted);">(${escapeHtml(p.koName)})</small></span>
                <span style="font-size: 0.8rem; color: var(--primary); font-weight: 600;">🚕 / →</span>
              </button>
            `;
          })
          .join("");
      }
      heroSearchResults.hidden = false;
    }

    function setSearchQuery(value) {
      state.search = value;
      exploreSearchInput.value = value;
      heroSearchInput.value = value;
      renderPlaces();
      renderHeroSearchPreview(value);
    }

    exploreSearchInput.addEventListener("input", (e) => {
      setSearchQuery(e.target.value);
    });

    heroSearchInput.addEventListener("input", (e) => {
      state.category = "all";
      document.querySelectorAll("[data-category]").forEach((el) => {
        const isAll = el.getAttribute("data-category") === "all";
        el.classList.toggle("active", isAll);
        el.setAttribute("aria-selected", String(isAll));
      });
      setSearchQuery(e.target.value);
    });

    heroSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      heroSearchResults.hidden = true;
      document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
    });

    heroSearchResults.addEventListener("click", (e) => {
      const pick = e.target.closest("[data-hero-pick]");
      if (!pick) return;
      heroSearchResults.hidden = true;
      openTaxiForPlace(pick.getAttribute("data-hero-pick"));
    });

    document.querySelectorAll("[data-quick-search]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-quick-search");
        state.category = "all";
        document.querySelectorAll("[data-category]").forEach((el) => {
          const isAll = el.getAttribute("data-category") === "all";
          el.classList.toggle("active", isAll);
          el.setAttribute("aria-selected", String(isAll));
        });
        setSearchQuery(q);
        heroSearchResults.hidden = true;
        document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
      });
    });

    // Phrase filter
    document.getElementById("phraseFilterBar").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-phrase-cat]");
      if (!btn) return;
      state.phraseCategory = btn.getAttribute("data-phrase-cat");
      document.querySelectorAll("[data-phrase-cat]").forEach((el) => {
        el.classList.toggle("active", el === btn);
      });
      renderPhrases();
    });

    // Station clicks
    document.getElementById("railStations").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-station-id]");
      if (!btn) return;
      state.selectedStation = btn.getAttribute("data-station-id");
      renderStations();
    });

    // Global delegated clicks for place actions, itinerary, phrases, modals
    document.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest("[data-toggle-trip]");
      if (toggleBtn) {
        const id = toggleBtn.getAttribute("data-toggle-trip");
        if (state.trip.includes(id)) {
          state.trip = state.trip.filter((x) => x !== id);
        } else {
          state.trip.push(id);
        }
        saveTrip();
        renderPlaces();
        renderItinerary();
        return;
      }

      const taxiBtn = e.target.closest("[data-open-taxi]");
      if (taxiBtn) {
        openTaxiForPlace(taxiBtn.getAttribute("data-open-taxi"));
        return;
      }

      const removeBtn = e.target.closest("[data-remove-trip]");
      if (removeBtn) {
        const id = removeBtn.getAttribute("data-remove-trip");
        state.trip = state.trip.filter((x) => x !== id);
        saveTrip();
        renderPlaces();
        renderItinerary();
        return;
      }

      const upBtn = e.target.closest("[data-move-up]");
      if (upBtn) {
        const idx = Number(upBtn.getAttribute("data-move-up"));
        if (idx > 0) {
          [state.trip[idx - 1], state.trip[idx]] = [state.trip[idx], state.trip[idx - 1]];
          saveTrip();
          renderItinerary();
        }
        return;
      }

      const downBtn = e.target.closest("[data-move-down]");
      if (downBtn) {
        const idx = Number(downBtn.getAttribute("data-move-down"));
        if (idx < state.trip.length - 1) {
          [state.trip[idx + 1], state.trip[idx]] = [state.trip[idx], state.trip[idx + 1]];
          saveTrip();
          renderItinerary();
        }
        return;
      }

      const presetBtn = e.target.closest("[data-preset]");
      if (presetBtn) {
        const key = presetBtn.getAttribute("data-preset");
        if (DATA.presets[key]) {
          state.trip = [...DATA.presets[key]];
          saveTrip();
          renderPlaces();
          renderItinerary();
          showToast("Course loaded into My Trip!");
        }
        return;
      }

      const speakBtn = e.target.closest("[data-speak]");
      if (speakBtn) {
        speakKorean(speakBtn.getAttribute("data-speak"));
        return;
      }

      const showPhraseBtn = e.target.closest("[data-show-phrase]");
      if (showPhraseBtn) {
        openLargePhrase(showPhraseBtn.getAttribute("data-show-phrase"));
        return;
      }

      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) {
        closeModal(closeBtn.getAttribute("data-close-modal"));
      }
    });

    // Itinerary toolbar
    document.getElementById("printItineraryBtn").addEventListener("click", () => {
      window.print();
    });

    document.getElementById("clearItineraryBtn").addEventListener("click", () => {
      state.trip = [];
      saveTrip();
      renderPlaces();
      renderItinerary();
    });

    // Taxi Modal buttons
    document.getElementById("taxiSpeakBtn").addEventListener("click", () => {
      speakKorean(state.currentTaxiText);
    });

    document.getElementById("taxiCopyBtn").addEventListener("click", () => {
      const addr = document.getElementById("taxiModalAddr").textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(() => showToast("Address copied!"));
      } else {
        showToast(addr);
      }
    });

    // Currency Modal
    document.getElementById("openQuickCurrencyBtn").addEventListener("click", () => {
      updateCurrency();
      openModal("currencyModal");
    });

    document.getElementById("targetCurrency").addEventListener("change", (e) => {
      const cur = e.target.value;
      document.getElementById("rateInput").value = DEFAULT_RATES[cur] || 1400;
      updateCurrency();
    });

    document.getElementById("krwInput").addEventListener("input", updateCurrency);
    document.getElementById("rateInput").addEventListener("input", updateCurrency);

    // Escape closes modals
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeModal("taxiModal");
        closeModal("currencyModal");
      }
    });
  }

  function init() {
    applyTranslations();
    renderPlaces();
    renderStations();
    renderItinerary();
    renderPhrases();
    bindEvents();
  }

  init();
})();
