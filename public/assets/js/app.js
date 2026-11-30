(function () {
  "use strict";

  let weddingConfig = null;
  let galleryItems = [];
  let currentGalleryIdx = 0;

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(rawUrl, fallback = "#") {
    const val = String(rawUrl || "").trim();
    if (!val) return fallback;
    if (val.startsWith("/") && !val.startsWith("//")) return val;
    try {
      const parsed = new URL(val, window.location.origin);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return val;
      }
    } catch {
      return fallback;
    }
    return fallback;
  }

  function formatRelativeDate(isoStr) {
    if (!isoStr) return "";
    try {
      const date = new Date(isoStr);
      return date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "";
    }
  }

  function initStaticArtworks() {
    document.querySelectorAll("[data-floral]").forEach((el) => {
      const side = el.getAttribute("data-floral") || "right";
      el.innerHTML = window.WeddingArt.flowerCluster(side);
    });

    const crown = document.getElementById("oval-crown-flower");
    if (crown) crown.innerHTML = window.WeddingArt.ovalCrownFlower();

    document.querySelectorAll("[data-torn]").forEach((el) => {
      const mode = el.getAttribute("data-torn");
      if (mode === "ivory-down") {
        el.innerHTML = window.WeddingArt.tornEdge("#F7F4EB", "down");
      } else if (mode === "ivory-up") {
        el.innerHTML = window.WeddingArt.tornEdge("#F7F4EB", "up");
      }
    });
  }

  function extractInitial(name, fallback) {
    const cleaned = String(name || "").replace(/^\[|\]$/g, "").trim();
    const match = cleaned.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/);
    return match ? match[0].toUpperCase() : fallback;
  }

  function renderMonograms(couple) {
    const left = escapeHtml(
      extractInitial(couple.groomFirstName || couple.groomFullName, couple.monogramLeft || "W")
    );
    const amp = escapeHtml(couple.monogramAmpersand || "&");
    const right = escapeHtml(
      extractInitial(couple.brideFirstName || couple.brideFullName, couple.monogramRight || "D")
    );
    const html = `<span class="mono-left">${left}</span><span class="mono-amp">${amp}</span><span class="mono-right">${right}</span>`;
    document.querySelectorAll("[data-monogram]").forEach((el) => {
      el.innerHTML = html;
    });
  }

  function applyGuestQueryParam() {
    const params = new URLSearchParams(window.location.search);
    let guest = (
      params.get("guest") ||
      params.get("to") ||
      params.get("kepada") ||
      params.get("nama") ||
      ""
    ).trim();

    if (!guest && window.location.hash) {
      const hashMatch = window.location.hash.match(/(?:guest|to|kepada|nama)=([^&]+)/i);
      if (hashMatch) {
        try {
          guest = decodeURIComponent(hashMatch[1].replace(/\+/g, " ")).trim();
        } catch {
          guest = hashMatch[1].replace(/\+/g, " ").trim();
        }
      }
    }

    if (!guest) return "";

    const pillContainer = document.getElementById("guest-pill-container");
    if (pillContainer) {
      pillContainer.innerHTML = `<div class="guest-personal-pill">Kepada Yth. <strong>${escapeHtml(guest)}</strong></div>`;
    }
    const curtainGuestName = document.getElementById("curtain-guest-name");
    if (curtainGuestName) {
      curtainGuestName.textContent = guest;
    }

    const wishSenderInput = document.getElementById("wish-sender");
    if (wishSenderInput && !wishSenderInput.value) wishSenderInput.value = guest;

    return guest;
  }

  let countdownTimerId = null;
  let triggerCountdownRoll = null;

  function startCountdown(isoDate) {
    const container = document.getElementById("countdown-row");
    if (!container || !isoDate) return;

    const targetTime = new Date(isoDate).getTime();
    if (Number.isNaN(targetTime)) return;

    if (countdownTimerId) {
      clearInterval(countdownTimerId);
      countdownTimerId = null;
    }

    container.innerHTML = `
      <div class="countdown-box"><span class="countdown-num" id="cd-days">0</span><span class="countdown-lbl">Hari</span></div>
      <div class="countdown-box"><span class="countdown-num" id="cd-hours">00</span><span class="countdown-lbl">Jam</span></div>
      <div class="countdown-box"><span class="countdown-num" id="cd-mins">00</span><span class="countdown-lbl">Menit</span></div>
      <div class="countdown-box"><span class="countdown-num" id="cd-secs">00</span><span class="countdown-lbl">Detik</span></div>
    `;

    const elDays = document.getElementById("cd-days");
    const elHours = document.getElementById("cd-hours");
    const elMins = document.getElementById("cd-mins");
    const elSecs = document.getElementById("cd-secs");

    let isRolling = false;
    let hasRolledOnScroll = false;

    const computeRemaining = () => {
      const diff = targetTime - Date.now();
      if (diff <= 0) return null;
      return {
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        mins: Math.floor((diff / (1000 * 60)) % 60),
        secs: Math.floor((diff / 1000) % 60),
      };
    };

    const updateDigit = (el, nextText, animateFlip) => {
      if (!el || el.textContent === nextText) return;
      el.textContent = nextText;
      if (animateFlip) {
        el.classList.remove("digit-tick");
        void el.offsetWidth;
        el.classList.add("digit-tick");
      }
    };

    function tick(animateFlip = true) {
      if (isRolling) return;
      const rem = computeRemaining();
      if (!rem) {
        container.innerHTML = `<div class="countdown-box" style="padding: 10px 20px;"><span class="countdown-lbl" style="margin:0;">Hari Bahagia Telah Tiba</span></div>`;
        if (countdownTimerId) {
          clearInterval(countdownTimerId);
          countdownTimerId = null;
        }
        return;
      }
      updateDigit(elDays, String(rem.days), animateFlip);
      updateDigit(elHours, String(rem.hours).padStart(2, "0"), animateFlip);
      updateDigit(elMins, String(rem.mins).padStart(2, "0"), animateFlip);
      updateDigit(elSecs, String(rem.secs).padStart(2, "0"), animateFlip);
    }

    triggerCountdownRoll = () => {
      if (hasRolledOnScroll) return;
      hasRolledOnScroll = true;
      const rem = computeRemaining();
      if (!rem) return;

      isRolling = true;
      [elDays, elHours, elMins, elSecs].forEach((el) => {
        if (!el) return;
        el.classList.remove("digit-spin-in");
        void el.offsetWidth;
        el.classList.add("digit-spin-in");
      });

      const durationMs = 1100;
      const startTs = performance.now();

      const rollFrame = (now) => {
        const progress = Math.min(1, (now - startTs) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        const live = computeRemaining() || rem;

        if (elDays) elDays.textContent = String(Math.round(live.days * eased));
        if (elHours) elHours.textContent = String(Math.round(live.hours * eased)).padStart(2, "0");
        if (elMins) elMins.textContent = String(Math.round(live.mins * eased)).padStart(2, "0");
        if (elSecs) elSecs.textContent = String(Math.round(live.secs * eased)).padStart(2, "0");

        if (progress < 1) {
          requestAnimationFrame(rollFrame);
        } else {
          isRolling = false;
          tick(false);
        }
      };

      requestAnimationFrame(rollFrame);
    };

    tick(false);
    countdownTimerId = setInterval(() => tick(true), 1000);
  }

  function renderInvitation(cfg, guestName) {
    weddingConfig = cfg;
    document.title = cfg.meta?.pageTitle || "The Wedding Invitation";

    const couple = cfg.couple || {};
    const dateInfo = cfg.date || {};
    const quote = cfg.quote || {};

    // 1. Cover & Opening Curtain (Urutan: Mempelai Pria ke-1, Mempelai Wanita ke-2)
    document.getElementById("cover-bride-first").textContent = couple.groomFullName || couple.groomFirstName || "SARWANI";
    document.getElementById("cover-groom-first").textContent = couple.brideFullName || couple.brideFirstName || "SITI MUADIAH";
    document.getElementById("cover-fullnames").textContent =
      `${couple.groomFullName || ""}  &  ${couple.brideFullName || ""}`;

    const curtainNamesEl = document.getElementById("curtain-couple-names");
    if (curtainNamesEl) {
      curtainNamesEl.textContent = `${couple.groomFirstName || "WANI"} & ${couple.brideFirstName || "DIAH"}`;
    }
    const curtainDateEl = document.getElementById("curtain-date");
    if (curtainDateEl) {
      curtainDateEl.textContent = dateInfo.fullDateDisplay || "";
    }

    const coverImg = document.getElementById("cover-photo");
    if (couple.coverPhoto) coverImg.src = couple.coverPhoto;

    document.getElementById("cover-month").textContent = dateInfo.month || "MEI";
    document.getElementById("cover-day").textContent = dateInfo.day || "18";
    document.getElementById("cover-year").textContent = dateInfo.year || "2026";
    document.getElementById("cover-quote").innerHTML =
      `${escapeHtml(quote.text || "")}<span class="cover-quote-source">${escapeHtml(quote.source || "")}</span>`;

    renderMonograms(couple);
    startCountdown(dateInfo.isoDate);

    // 2. Wedding Schedule
    const sched = cfg.schedule || {};
    const curvedTextEl = document.getElementById("schedule-curved-title");
    if (curvedTextEl && sched.curvedTitle) {
      curvedTextEl.textContent = sched.curvedTitle;
    }
    const schedList = document.getElementById("schedule-list");
    schedList.innerHTML = (sched.items || [])
      .map(
        (item) => `
        <li class="schedule-item">
          <span class="schedule-time">${escapeHtml(item.time)}</span>
          <h3 class="schedule-name">${escapeHtml(item.title)}</h3>
          ${item.note ? `<p class="schedule-note">${escapeHtml(item.note)}</p>` : ""}
        </li>
      `
      )
      .join("");

    // 3. Our Love Story
    const story = cfg.loveStory || {};
    if (story.bannerPhoto) document.getElementById("story-banner-photo").src = story.bannerPhoto;
    document.getElementById("story-lead").textContent = story.introLead || "";
    document.getElementById("story-chapters").innerHTML = (story.chapters || [])
      .map(
        (ch, idx) => `
        <article class="story-card ${idx % 2 === 1 ? "reverse" : ""}">
          <div class="story-photo-wrap">
            <img src="${escapeHtml(ch.photo)}" alt="${escapeHtml(ch.title)}" decoding="async" />
          </div>
          <div>
            <p class="story-chapter-label">${escapeHtml(ch.label || "")}</p>
            <h3 class="story-chapter-title">${escapeHtml(ch.title)}</h3>
            <p class="story-chapter-date">${escapeHtml(ch.date || "")}</p>
            <p class="story-chapter-text">${escapeHtml(ch.narrative || "")}</p>
          </div>
        </article>
      `
      )
      .join("");

    // 4. Keluarga & Pendamping
    const ent = cfg.entourage || {};
    document.getElementById("entourage-subtitle").textContent = ent.subtitle || "";
    const bp = ent.brideParents || {};
    const gp = ent.groomParents || {};
    document.getElementById("entourage-parents").innerHTML = `
      <div>
        <p class="entourage-role-label">${escapeHtml(bp.label || "Orang Tua Mempelai Wanita")}</p>
        <p class="entourage-names">${escapeHtml(bp.father || "")}<br/>${escapeHtml(bp.mother || "")}</p>
      </div>
      <div>
        <p class="entourage-role-label">${escapeHtml(gp.label || "Orang Tua Mempelai Pria")}</p>
        <p class="entourage-names">${escapeHtml(gp.father || "")}<br/>${escapeHtml(gp.mother || "")}</p>
      </div>
    `;

    // 8. Sambutan & Foto Mempelai
    const rec = cfg.receptionSpotlight || {};
    document.getElementById("reception-welcome-message").textContent = rec.welcomeMessage || "";
    document.getElementById("reception-script-wish").textContent = rec.scriptWish || "Kami menantikan kehadiran Anda!";
    if (rec.extraPhoto) document.getElementById("reception-extra-photo").src = rec.extraPhoto;

    // 9. Wedding Gallery
    const gal = cfg.gallery || {};
    if (gal.bannerPhoto) document.getElementById("gallery-banner-photo").src = gal.bannerPhoto;
    galleryItems = gal.items || [];
    const galGrid = document.getElementById("gallery-grid");
    galGrid.innerHTML = galleryItems
      .map(
        (item, idx) => `
        <button
          type="button"
          class="gallery-tile ${escapeHtml(item.orientation || "portrait")}"
          data-gallery-idx="${idx}"
          aria-label="Lihat foto ${escapeHtml(item.caption || item.alt || "")}"
        >
          <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.alt || "")}" decoding="async" ${item.position ? `style="object-position: ${escapeHtml(item.position)};"` : ""} />
          ${item.caption ? `<span class="gallery-tile-caption">${escapeHtml(item.caption)}</span>` : ""}
        </button>
      `
      )
      .join("");

    // 10. Ucapan, Doa & Daftar Hadir banner
    const rsvp = cfg.rsvp || {};
    const wishesBanner = document.getElementById("wishes-banner-photo");
    if (wishesBanner && rsvp.bannerPhoto) wishesBanner.src = rsvp.bannerPhoto;

    // 12. Wedding Gift (Kartu ATM BCA & DANA)
    const gift = cfg.gift || {};
    document.getElementById("gift-intro").textContent = gift.intro || "";
    const chipSvg = `
      <svg width="34" height="25" viewBox="0 0 36 26" fill="none" aria-hidden="true">
        <rect x="0.75" y="0.75" width="34.5" height="24.5" rx="4.5" fill="url(#chipGrad)" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
        <path d="M12 1V25M24 1V25M1 9H12M1 17H12M24 9H35M24 17H35M12 13H24" stroke="rgba(24,63,112,0.45)" stroke-width="1"/>
        <defs>
          <linearGradient id="chipGrad" x1="0" y1="0" x2="36" y2="26" gradientUnits="userSpaceOnUse">
            <stop stop-color="#F2F6FA"/>
            <stop offset="0.5" stop-color="#D4E2F0"/>
            <stop offset="1" stop-color="#A6BFD8"/>
          </linearGradient>
        </defs>
      </svg>
    `;
    const contactlessSvg = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="M8.5 16.5a6.5 6.5 0 0 1 0-9"/>
        <path d="M12 19a10 10 0 0 1 0-14"/>
        <path d="M15.5 21.5a13.5 13.5 0 0 1 0-19"/>
      </svg>
    `;
    const danaIconSvg = `
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="rgba(255,255,255,0.95)"/>
        <path d="M6.5 11.2C8.4 9.5 10.6 9.5 12 11.2C13.4 12.9 15.6 12.9 17.5 11.2V13.8C15.6 15.5 13.4 15.5 12 13.8C10.6 12.1 8.4 12.1 6.5 13.8V11.2Z" fill="#108EE9"/>
      </svg>
    `;

    const formatAtmNumber = (num) => {
      const clean = String(num || "").replace(/\s+/g, "");
      return clean.replace(/(.{4})/g, "$1 ").trim();
    };

    document.getElementById("gift-accounts-grid").innerHTML = (gift.accounts || [])
      .map((acc, idx) => {
        const lower = `${acc.type || ""} ${acc.bankName || ""}`.toLowerCase();
        const isDana = lower.includes("dana");
        const cardClass = isDana ? "atm-dana" : "atm-bca";
        const brandTitle = isDana ? `${danaIconSvg}<span>DANA</span>` : `<span>BCA</span>`;
        const brandSub = isDana ? "Dompet Digital" : "Paspor Debit";
        const numLabel = isDana ? "Nomor DANA" : "Nomor Rekening";

        return `
        <div class="gift-card atm-card ${cardClass}">
          <div class="atm-top-row">
            <div class="atm-chip-group">
              ${chipSvg}
              ${contactlessSvg}
            </div>
            <div class="atm-brand-wrap">
              <span class="atm-brand-logo ${isDana ? "is-dana" : "is-bca"}">${brandTitle}</span>
              <span class="atm-brand-sub">${escapeHtml(brandSub)}</span>
            </div>
          </div>

          <div class="atm-number-wrap">
            <span class="atm-number-label">${numLabel}</span>
            <p class="atm-number" id="gift-acc-${idx}">${escapeHtml(formatAtmNumber(acc.accountNumber))}</p>
          </div>

          <div class="atm-bottom-row">
            <div class="atm-holder-wrap">
              <span class="atm-holder-label">Atas Nama</span>
              <p class="atm-holder">${escapeHtml(acc.accountHolder)}</p>
            </div>
            <button type="button" class="atm-copy-btn copy-acc-btn" data-copy-text="${escapeHtml(acc.accountNumber)}">
              Salin
            </button>
          </div>
        </div>
      `;
      })
      .join("");

    const ship = gift.shippingAddress || {};
    const shippingBox = document.getElementById("gift-shipping-box");
    if (ship.address) {
      shippingBox.innerHTML = `
        <p class="tracked-kicker" style="font-size: 10px; margin-bottom: 6px;">ALAMAT PENGIRIMAN HADIAH</p>
        <p class="entourage-names" style="font-size: 15.5px; margin-bottom: 4px;"><strong>${escapeHtml(ship.recipient || "")}</strong></p>
        <p class="story-chapter-text" style="margin-bottom: 10px;">${escapeHtml(ship.address)}</p>
        <button type="button" class="btn-outline-navy copy-acc-btn" data-copy-text="${escapeHtml(`${ship.recipient} - ${ship.address}`)}" style="margin-top: 0; padding: 7px 14px;">
          Salin Alamat
        </button>
      `;
      shippingBox.style.display = "block";
    } else {
      shippingBox.style.display = "none";
    }

    // 13. Peta Lokasi Google Maps
    const mapCfg = cfg.mapSection || {};
    document.getElementById("map-title").textContent = mapCfg.title || "Peta Lokasi";
    document.getElementById("map-subtitle").textContent = mapCfg.subtitle || "";
    renderInteractiveMap();

    // 14. Penutup
    const closing = cfg.closing || {};
    if (couple.closingPhoto) document.getElementById("closing-photo").src = couple.closingPhoto;
    document.getElementById("closing-script").textContent = closing.scriptClosing || "Dengan Penuh Cinta";
    document.getElementById("closing-names").textContent =
      `${couple.groomFirstName || ""} & ${couple.brideFirstName || ""}`;
    document.getElementById("closing-date").textContent = dateInfo.fullDateDisplay || "";
    document.getElementById("closing-thankyou").textContent = closing.thankYouText || "";
    document.getElementById("closing-quote").textContent = closing.quote || "";
    document.getElementById("closing-reminder").textContent = closing.gentleReminder || "";
  }

  function buildGoogleMapsEmbedUrl(venue, mapCfg) {
    if (venue && venue.embedUrl) return safeUrl(venue.embedUrl, "https://maps.google.com/maps?q=Jakarta&output=embed");
    if (mapCfg && mapCfg.embedUrl) return safeUrl(mapCfg.embedUrl, "https://maps.google.com/maps?q=Jakarta&output=embed");

    const mapsUrl = (venue && venue.mapsUrl) || "";
    if (mapsUrl.includes("/maps/embed")) return safeUrl(mapsUrl, "https://maps.google.com/maps?q=Jakarta&output=embed");

    let query = "";
    try {
      const parsed = new URL(mapsUrl);
      const qParam = parsed.searchParams.get("q") || parsed.searchParams.get("query");
      if (qParam) query = qParam;
    } catch {
      // ignore invalid URL
    }

    if (!query && venue) {
      const cleanName = String(venue.name || "").replace(/\[.*?\]/g, "").trim();
      const rawAddr = String(venue.address || "").replace(/\[.*?\]/g, "").trim();
      const geoAddr = rawAddr
        .replace(/\bRt\.?\s*\d+\s*/gi, "")
        .replace(/\bRw\.?\s*\d+\s*/gi, "")
        .replace(/\bDes\.?\s+/gi, "Desa ")
        .replace(/\s+,/g, ",")
        .replace(/\s{2,}/g, " ")
        .trim();
      const isResidence = /\bkediaman\b|\brumah\b/i.test(cleanName);
      query = isResidence && geoAddr
        ? geoAddr
        : [cleanName, geoAddr].filter(Boolean).join(", ");
    }

    if (!query) {
      query = (mapCfg && mapCfg.fallbackQuery) || "Jakarta, Indonesia";
    }

    return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  }

  function renderInteractiveMap() {
    if (!weddingConfig) return;
    const venues = weddingConfig.venues || {};
    const venue = venues.ceremony || {};
    const mapCfg = weddingConfig.mapSection || {};

    const iframe = document.getElementById("google-map-iframe");
    if (iframe) {
      iframe.src = buildGoogleMapsEmbedUrl(venue, mapCfg);
    }

    const labelEl = document.getElementById("map-venue-label");
    if (labelEl) {
      labelEl.textContent = `${venue.label || "AKAD NIKAH"} — ${venue.name || ""}`;
    }

    const addrEl = document.getElementById("map-venue-address");
    if (addrEl) {
      addrEl.textContent = venue.address || "";
    }

    const linkEl = document.getElementById("map-direct-link");
    if (linkEl) {
      linkEl.href = safeUrl(venue.mapsUrl, "https://maps.google.com");
    }
  }

  // =========================================
  // INTERACTIVE HANDLERS
  // =========================================
  let triggerMusicFromCurtain = null;
  let triggerAutoScrollFromCurtain = null;
  let triggerScrollAnimationsOnOpen = null;
  let invitationIsOpened = false;

  function forceScrollToTop() {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }

  function setupOpeningCurtain() {
    const curtain = document.getElementById("opening-curtain");
    const openBtn = document.getElementById("open-invitation-btn");
    const sheet = document.getElementById("invitation-sheet");
    forceScrollToTop();

    if (!curtain || !openBtn) {
      document.body.classList.remove("curtain-locked");
      invitationIsOpened = true;
      return;
    }

    if (sheet) sheet.classList.add("entrance-ready");

    const openNow = () => {
      if (curtain.classList.contains("is-opening")) return;
      invitationIsOpened = true;
      curtain.classList.add("is-opening");
      document.body.classList.remove("curtain-locked");
      forceScrollToTop();

      if (sheet) {
        sheet.classList.remove("entrance-ready");
        sheet.classList.add("entrance-play");
      }

      if (typeof triggerMusicFromCurtain === "function") {
        triggerMusicFromCurtain();
      }

      if (typeof triggerScrollAnimationsOnOpen === "function") {
        setTimeout(triggerScrollAnimationsOnOpen, 220);
      }

      setTimeout(() => {
        curtain.classList.add("is-hidden");
        forceScrollToTop();
        if (typeof triggerAutoScrollFromCurtain === "function") {
          triggerAutoScrollFromCurtain(true);
        }
      }, 950);
    };

    openBtn.addEventListener("click", openNow);
  }

  function setupAutoScroll() {
    const btn = document.getElementById("auto-scroll-btn");
    if (!btn) return;

    let isScrolling = false;
    let rafId = null;
    let lastTs = 0;
    let subPixelAcc = 0;
    const SPEED_PX_PER_SEC = 52; // Kecepatan standar nyaman dibaca

    const stopScroll = () => {
      isScrolling = false;
      btn.classList.remove("active");
      btn.title = "Gulir Otomatis";
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTs = 0;
      subPixelAcc = 0;
    };

    const step = (ts) => {
      if (!isScrolling) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const modal = document.getElementById("lightbox-modal");
      if (modal && modal.classList.contains("open")) {
        stopScroll();
        return;
      }

      subPixelAcc += SPEED_PX_PER_SEC * dt;
      const wholePx = Math.floor(subPixelAcc);
      if (wholePx >= 1) {
        subPixelAcc -= wholePx;
        window.scrollBy({ top: wholePx, left: 0, behavior: "instant" });
      }

      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (atBottom) {
        stopScroll();
        return;
      }

      rafId = requestAnimationFrame(step);
    };

    const startScroll = (fromTop = false) => {
      if (isScrolling) return;
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (fromTop) {
        forceScrollToTop();
      } else if (atBottom) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      isScrolling = true;
      btn.classList.add("active");
      btn.title = "Jeda Gulir Otomatis";
      lastTs = 0;
      subPixelAcc = 0;
      rafId = requestAnimationFrame(step);
    };

    triggerAutoScrollFromCurtain = () => startScroll(true);

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isScrolling) {
        stopScroll();
      } else {
        startScroll();
      }
    });

    // Pause automatically if guest manually scrolls with wheel or touch
    ["wheel", "touchstart"].forEach((evt) => {
      window.addEventListener(
        evt,
        () => {
          if (isScrolling) stopScroll();
        },
        { passive: true }
      );
    });
  }

  let musicControllerBound = false;

  function setupBackgroundMusic(musicCfg) {
    const audio = document.getElementById("bg-music");
    const btn = document.getElementById("music-disc-btn");
    if (!audio || !btn) return;

    if (!musicCfg || musicCfg.enabled === false || !musicCfg.src) {
      btn.style.display = "none";
      if (!audio.paused) audio.pause();
      return;
    }

    if (audio.getAttribute("data-loaded-src") !== musicCfg.src) {
      audio.src = musicCfg.src;
      audio.setAttribute("data-loaded-src", musicCfg.src);
    }
    audio.loop = true;
    audio.volume = typeof musicCfg.volume === "number" ? Math.min(1, Math.max(0, musicCfg.volume)) : 0.45;
    btn.style.display = "flex";
    btn.title = `${musicCfg.title || "Musik Pernikahan"} — Putar / Jeda`;

    if (musicControllerBound) return;
    musicControllerBound = true;

    let userManuallyPaused = false;
    let unlockBound = false;
    let playInFlight = false;

    const syncButtonState = () => {
      const isPlaying = !audio.paused && !audio.ended;
      btn.classList.toggle("playing", isPlaying);
      btn.classList.toggle("paused", !isPlaying);
    };

    audio.addEventListener("play", syncButtonState);
    audio.addEventListener("pause", syncButtonState);

    const removeUnlockListeners = () => {
      if (!unlockBound) return;
      unlockBound = false;
      ["pointerdown", "touchstart", "click", "keydown", "wheel"].forEach((evt) => {
        window.removeEventListener(evt, tryUnlockPlay, { capture: true });
      });
    };

    const safePlay = (fromManualResume = false) => {
      if (!invitationIsOpened && !fromManualResume) return;
      if (!fromManualResume && userManuallyPaused) return;
      // Jangan pernah memanggil play() jika lagu sudah berjalan atau sedang dalam proses mulai
      if (!audio.paused || playInFlight) {
        if (!audio.paused) removeUnlockListeners();
        return;
      }
      playInFlight = true;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            playInFlight = false;
            removeUnlockListeners();
            syncButtonState();
          })
          .catch(() => {
            playInFlight = false;
            syncButtonState();
            if (invitationIsOpened && !userManuallyPaused && !unlockBound) {
              unlockBound = true;
              ["pointerdown", "touchstart", "click", "keydown", "wheel"].forEach((evt) => {
                window.addEventListener(evt, tryUnlockPlay, { capture: true, passive: true });
              });
            }
          });
      } else {
        playInFlight = false;
        removeUnlockListeners();
        syncButtonState();
      }
    };

    const tryUnlockPlay = () => {
      if (!invitationIsOpened || userManuallyPaused || !audio.paused) {
        if (!audio.paused || userManuallyPaused) removeUnlockListeners();
        return;
      }
      safePlay(false);
    };

    triggerMusicFromCurtain = () => {
      if (!invitationIsOpened || musicCfg.autoplay === false || userManuallyPaused) return;
      safePlay(false);
    };

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (audio.paused) {
        userManuallyPaused = false;
        safePlay(true);
      } else {
        userManuallyPaused = true;
        removeUnlockListeners();
        audio.pause();
        syncButtonState();
      }
    });

    syncButtonState();

    // Jangan putar lagu otomatis sebelum tamu membuka undangan melalui tombol "Buka Undangan"
    if (invitationIsOpened && musicCfg.autoplay !== false) {
      safePlay(false);
    }
  }

  function setupGalleryLightbox() {
    const modal = document.getElementById("lightbox-modal");
    const imgEl = document.getElementById("lightbox-img");
    const capEl = document.getElementById("lightbox-caption");
    const closeBtn = document.getElementById("lightbox-close");
    const prevBtn = document.getElementById("lightbox-prev");
    const nextBtn = document.getElementById("lightbox-next");

    function showSlide(idx) {
      if (!galleryItems.length) return;
      currentGalleryIdx = (idx + galleryItems.length) % galleryItems.length;
      const item = galleryItems[currentGalleryIdx];
      imgEl.style.opacity = "0";
      setTimeout(() => {
        imgEl.src = item.src;
        imgEl.alt = item.alt || "";
        capEl.textContent = item.caption
          ? `${item.caption} (${currentGalleryIdx + 1}/${galleryItems.length})`
          : `${currentGalleryIdx + 1}/${galleryItems.length}`;
        imgEl.style.opacity = "1";
      }, 120);
    }

    function openLightbox(idx) {
      showSlide(idx);
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
    }

    function closeLightbox() {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    }

    document.getElementById("gallery-grid").addEventListener("click", (e) => {
      const tile = e.target.closest("[data-gallery-idx]");
      if (!tile) return;
      openLightbox(Number(tile.getAttribute("data-gallery-idx")));
    });

    closeBtn.addEventListener("click", closeLightbox);
    prevBtn.addEventListener("click", () => showSlide(currentGalleryIdx - 1));
    nextBtn.addEventListener("click", () => showSlide(currentGalleryIdx + 1));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeLightbox();
    });

    document.addEventListener("keydown", (e) => {
      if (!modal.classList.contains("open")) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") showSlide(currentGalleryIdx - 1);
      if (e.key === "ArrowRight") showSlide(currentGalleryIdx + 1);
    });
  }

  function setupCopyButtons() {
    document.body.addEventListener("click", async (e) => {
      const btn = e.target.closest(".copy-acc-btn");
      if (!btn) return;
      const text = btn.getAttribute("data-copy-text") || "";
      const original = btn.textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "Tersalin!";
      } catch {
        const tmp = document.createElement("textarea");
        tmp.value = text;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand("copy");
        document.body.removeChild(tmp);
        btn.textContent = "Tersalin!";
      }
      setTimeout(() => {
        btn.textContent = original;
      }, 1800);
    });
  }

  async function loadWishes() {
    const listEl = document.getElementById("wishes-list");
    try {
      const res = await fetch("/api/wishes");
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      renderWishesList(data.items || [], data.summary || null);
    } catch {
      listEl.innerHTML = `<p class="story-chapter-text" style="text-align:center;">Belum ada ucapan yang dapat dimuat saat ini.</p>`;
    }
  }

  function attendanceBadgeMeta(status) {
    if (status === "Tidak Hadir") return { cls: "tidak", label: "Tidak Hadir" };
    if (status === "Masih Belum Pasti") return { cls: "ragu", label: "Masih Belum Pasti" };
    return { cls: "hadir", label: "Hadir" };
  }

  function renderWishesList(items, summary) {
    const summaryEl = document.getElementById("wishes-attendance-summary");
    if (summaryEl) {
      const counts = summary || {
        hadir: items.filter((i) => (i.attendance || "Hadir") === "Hadir").length,
        belumPasti: items.filter((i) => i.attendance === "Masih Belum Pasti").length,
        tidakHadir: items.filter((i) => i.attendance === "Tidak Hadir").length,
      };
      summaryEl.innerHTML = `
        <div class="wish-summary-chip">
          <span class="wish-summary-num">${counts.hadir || 0}</span>
          <span class="wish-summary-lbl">Hadir</span>
        </div>
        <div class="wish-summary-chip">
          <span class="wish-summary-num">${counts.belumPasti || 0}</span>
          <span class="wish-summary-lbl">Masih Ragu</span>
        </div>
        <div class="wish-summary-chip">
          <span class="wish-summary-num">${counts.tidakHadir || 0}</span>
          <span class="wish-summary-lbl">Tidak Hadir</span>
        </div>
      `;
    }

    const listEl = document.getElementById("wishes-list");
    if (!items.length) {
      listEl.innerHTML = `<p class="story-chapter-text" style="text-align:center;">Jadilah yang pertama mengirimkan doa &amp; konfirmasi kehadiran.</p>`;
      return;
    }
    listEl.innerHTML = items
      .map((w) => {
        const badge = attendanceBadgeMeta(w.attendance || "Hadir");
        return `
        <article class="wish-card">
          <div class="wish-header">
            <div class="wish-sender-group">
              <span class="wish-sender">${escapeHtml(w.sender_name)}</span>
              <span class="wish-attendance-badge ${badge.cls}">${escapeHtml(badge.label)}</span>
            </div>
            <span class="wish-time">${escapeHtml(formatRelativeDate(w.created_at))}</span>
          </div>
          <p class="wish-message">${escapeHtml(w.message)}</p>
        </article>
      `;
      })
      .join("");
  }

  function setupForms() {
    const wishForm = document.getElementById("wish-form");
    const wishFeedback = document.getElementById("wish-feedback");
    const wishBtn = document.getElementById("wish-submit-btn");
    if (!wishForm) return;

    wishForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      wishFeedback.className = "form-feedback";
      wishFeedback.textContent = "";
      wishBtn.disabled = true;
      wishBtn.textContent = "Mengirim...";

      const fd = new FormData(wishForm);
      const payload = {
        sender_name: String(fd.get("sender_name") || "").trim(),
        attendance: String(fd.get("attendance") || "Hadir").trim(),
        message: String(fd.get("message") || "").trim(),
      };

      try {
        const res = await fetch("/api/wishes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal mengirim ucapan.");

        wishFeedback.className = "form-feedback success";
        wishFeedback.textContent = `Terima kasih, ${payload.sender_name}! Ucapan & konfirmasi kehadiran ("${payload.attendance}") telah tersimpan.`;
        wishForm.reset();
        await loadWishes();
      } catch (err) {
        wishFeedback.className = "form-feedback error";
        wishFeedback.textContent = err.message || "Terjadi kesalahan saat mengirim ucapan.";
      } finally {
        wishBtn.disabled = false;
        wishBtn.textContent = "Kirim Ucapan & Kehadiran";
      }
    });
  }

  function setupScrollReveal() {
    const els = document.querySelectorAll(".reveal-on-scroll");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: "40px 0px 40px 0px" }
    );
    els.forEach((el) => observer.observe(el));
  }

  function setupPhotoScrollAnimations() {
    const photoContainers = document.querySelectorAll(
      "#story-chapters .story-photo-wrap, .venue-photo-frame, .torn-banner-media, .reception-extra-photo, .gallery-tile, .closing-photo-frame"
    );
    if (!photoContainers.length) return;

    photoContainers.forEach((el, idx) => {
      el.classList.add("photo-reveal");
      if (el.classList.contains("gallery-tile")) {
        el.style.transitionDelay = `${(idx % 2) * 90}ms`;
      }
    });

    if (!("IntersectionObserver" in window)) {
      photoContainers.forEach((el) => el.classList.add("photo-visible"));
      return;
    }

    const photoObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("photo-visible");
            photoObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.02, rootMargin: "40px 0px 40px 0px" }
    );

    photoContainers.forEach((el) => photoObserver.observe(el));
  }

  function setupElementScrollAnimations() {
    const targets = document.querySelectorAll(
      [
        "#cover-fullnames",
        "#cover-date-strip",
        "#cover-quote",
        ".countdown-box",
        ".oval-arch-outer",
        ".schedule-item",
        ".story-lead",
        ".story-card",
        ".entourage-block .script-title",
        ".parents-grid",
        ".reception-spotlight > h2",
        ".reception-spotlight > p",
        ".rsvp-card-frame",
        "#wishes .script-title",
        "#wish-form",
        "#gift .script-title",
        ".gift-card",
        ".gift-shipping-box",
        "#peta-lokasi .script-title",
        ".map-card",
        "#closing .script-title",
        ".closing-heart",
        ".closing-names",
        ".closing-date",
        "#closing-thankyou",
        "#closing-quote",
        "#closing-reminder",
      ].join(", ")
    );
    if (!targets.length) return;

    targets.forEach((el) => {
      el.classList.add("scroll-animate");
    });

    // Beri jeda berurutan pada kotak hitung mundur dan item jadwal
    document.querySelectorAll(".countdown-box").forEach((box, idx) => {
      box.style.transitionDelay = `${idx * 85}ms`;
    });
    document.querySelectorAll(".schedule-item").forEach((item, idx) => {
      item.style.transitionDelay = `${idx * 80}ms`;
    });

    const startObserving = () => {
      if (!("IntersectionObserver" in window)) {
        targets.forEach((el) => el.classList.add("in-view"));
        return;
      }
      const elemObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in-view");
              if (
                entry.target.classList.contains("countdown-box") &&
                typeof triggerCountdownRoll === "function"
              ) {
                triggerCountdownRoll();
              }
              elemObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -18px 0px" }
      );
      targets.forEach((el) => elemObserver.observe(el));
    };

    if (invitationIsOpened) {
      startObserving();
    } else {
      triggerScrollAnimationsOnOpen = startObserving;
    }
  }

  async function bootstrap() {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    forceScrollToTop();
    window.addEventListener("pageshow", () => {
      if (!invitationIsOpened) forceScrollToTop();
    });

    initStaticArtworks();
    setupOpeningCurtain();
    setupAutoScroll();
    setupGalleryLightbox();
    setupCopyButtons();
    setupForms();
    setupScrollReveal();

    const guestName = applyGuestQueryParam();

    try {
      const res = await fetch("/api/config");
      if (!res.ok) throw new Error("Failed to load wedding config");
      const cfg = await res.json();
      renderInvitation(cfg, guestName);
      setupElementScrollAnimations();
      setupPhotoScrollAnimations();
      setupBackgroundMusic(cfg.music);
    } catch (err) {
      console.error(err);
      setupElementScrollAnimations();
      setupPhotoScrollAnimations();
    }

    await loadWishes();
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
