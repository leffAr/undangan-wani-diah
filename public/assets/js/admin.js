(function () {
  "use strict";

  const STORAGE_KEY = "wedding_admin_key";
  let adminKey = sessionStorage.getItem(STORAGE_KEY) || "";
  let allRsvps = [];
  let currentConfig = null;

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const ID_WEEKDAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const ID_MONTHS_FULL = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];
  const ID_MONTHS_SHORT = [
    "JAN", "FEB", "MAR", "APR", "MEI", "JUN",
    "JUL", "AGU", "SEP", "OKT", "NOV", "DES",
  ];

  function parseDatePartsFromIso(isoStr) {
    const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (!m) return null;
    return {
      year: m[1],
      monthIdx: Math.max(0, Math.min(11, Number(m[2]) - 1)),
      day: m[3],
      dateInput: `${m[1]}-${m[2]}-${m[3]}`,
      timeInput: m[4] && m[5] ? `${m[4]}:${m[5]}` : "09:00",
    };
  }

  function formatIdDateDisplay(yyyyMmDd, includeWeekday = true) {
    const m = String(yyyyMmDd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(d.getTime())) return "";
    const monthName = ID_MONTHS_FULL[d.getMonth()];
    const dayNum = String(d.getDate());
    const yearNum = String(d.getFullYear());
    if (!includeWeekday) return `${dayNum} ${monthName} ${yearNum}`;
    const weekday = ID_WEEKDAYS[d.getDay()];
    return `${weekday}, ${dayNum} ${monthName} ${yearNum}`;
  }

  function formatDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  async function apiFetch(url, options = {}) {
    const headers = Object.assign({}, options.headers || {}, {
      "X-Admin-Key": adminKey,
    });
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, Object.assign({}, options, { headers }));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  function showDashboard(show) {
    document.getElementById("login-view").style.display = show ? "none" : "block";
    document.getElementById("dashboard-view").style.display = show ? "block" : "none";
    document.getElementById("logout-btn").style.display = show ? "inline-flex" : "none";
  }

  function renderStats(stats) {
    const grid = document.getElementById("stats-grid");
    grid.innerHTML = `
      <div class="stat-card">
        <div class="stat-num">${stats.totalResponses || 0}</div>
        <div class="stat-lbl">Total Responden RSVP</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${stats.attendingCount || 0}</div>
        <div class="stat-lbl">Konfirmasi Hadir</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${stats.attendingGuests || 0}</div>
        <div class="stat-lbl">Estimasi Total Tamu</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${stats.uncertainCount || 0}</div>
        <div class="stat-lbl">Masih Belum Pasti</div>
      </div>
      <div class="stat-card">
        <div class="stat-num">${stats.notAttendingCount || 0}</div>
        <div class="stat-lbl">Tidak Hadir</div>
      </div>
    `;
  }

  function badgeClass(status) {
    if (status === "Hadir") return "hadir";
    if (status === "Tidak Hadir") return "tidak";
    return "ragu";
  }

  function renderRsvpTable() {
    const search = (document.getElementById("rsvp-search").value || "").trim().toLowerCase();
    const filter = document.getElementById("rsvp-filter").value;
    const tbody = document.getElementById("rsvp-tbody");

    const filtered = allRsvps.filter((item) => {
      const matchName = item.guest_name.toLowerCase().includes(search);
      const matchStatus = filter === "ALL" || item.attendance === filter;
      return matchName && matchStatus;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--text-muted);">Belum ada data RSVP yang cocok.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (r) => `
      <tr data-rsvp-id="${r.id}">
        <td><strong>${escapeHtml(r.guest_name)}</strong></td>
        <td>
          <input type="number" min="1" max="20" value="${r.guest_count}" class="rsvp-count-edit" style="width: 64px; padding: 4px 6px;" />
        </td>
        <td>
          <select class="rsvp-status-edit" style="padding: 4px 6px;">
            <option value="Hadir" ${r.attendance === "Hadir" ? "selected" : ""}>Hadir</option>
            <option value="Tidak Hadir" ${r.attendance === "Tidak Hadir" ? "selected" : ""}>Tidak Hadir</option>
            <option value="Masih Belum Pasti" ${r.attendance === "Masih Belum Pasti" ? "selected" : ""}>Masih Belum Pasti</option>
          </select>
          <div style="margin-top: 4px;"><span class="badge ${badgeClass(r.attendance)}">${escapeHtml(r.attendance)}</span></div>
        </td>
        <td>${escapeHtml(r.message || "-")}</td>
        <td style="white-space: nowrap; font-size: 11.5px; color: var(--text-muted);">${escapeHtml(formatDate(r.created_at))}</td>
        <td style="white-space: nowrap;">
          <button type="button" class="btn secondary rsvp-save-btn" style="padding: 6px 10px; font-size: 10px;">Simpan</button>
          <button type="button" class="btn danger rsvp-del-btn">Hapus</button>
        </td>
      </tr>
    `
      )
      .join("");
  }

  async function loadRsvps() {
    const data = await apiFetch("/api/rsvp");
    allRsvps = data.items || [];
    renderStats(data.stats || {});
    renderRsvpTable();
    document.getElementById("export-csv-btn").href = `/api/rsvp/export?key=${encodeURIComponent(adminKey)}`;
  }

  async function loadWishes() {
    const res = await fetch("/api/wishes");
    const data = await res.json();
    const tbody = document.getElementById("wishes-tbody");
    const items = data.items || [];
    if (!items.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--text-muted);">Belum ada ucapan.</td></tr>`;
      return;
    }
    tbody.innerHTML = items
      .map(
        (w) => `
      <tr data-wish-id="${w.id}">
        <td><strong>${escapeHtml(w.sender_name)}</strong></td>
        <td><span class="badge ${badgeClass(w.attendance || "Hadir")}">${escapeHtml(w.attendance || "Hadir")}</span></td>
        <td>${escapeHtml(w.message)}</td>
        <td style="white-space: nowrap; font-size: 11.5px; color: var(--text-muted);">${escapeHtml(formatDate(w.created_at))}</td>
        <td><button type="button" class="btn danger wish-del-btn">Hapus</button></td>
      </tr>
    `
      )
      .join("");
  }

  async function loadConfigEditor() {
    const cfg = await apiFetch("/api/admin/config");
    currentConfig = cfg;
    document.getElementById("cfg-page-title").value = cfg.meta?.pageTitle || "";
    document.getElementById("cfg-bride-first").value = cfg.couple?.brideFirstName || "";
    document.getElementById("cfg-bride-full").value = cfg.couple?.brideFullName || "";
    document.getElementById("cfg-groom-first").value = cfg.couple?.groomFirstName || "";
    document.getElementById("cfg-groom-full").value = cfg.couple?.groomFullName || "";
    document.getElementById("cfg-bride-father").value = cfg.entourage?.brideParents?.father || "";
    document.getElementById("cfg-bride-mother").value = cfg.entourage?.brideParents?.mother || "";
    document.getElementById("cfg-groom-father").value = cfg.entourage?.groomParents?.father || "";
    document.getElementById("cfg-groom-mother").value = cfg.entourage?.groomParents?.mother || "";

    const isoParts = parseDatePartsFromIso(cfg.date?.isoDate);
    document.getElementById("cfg-event-date").value = isoParts ? isoParts.dateInput : "";
    document.getElementById("cfg-event-time").value = isoParts ? isoParts.timeInput : "09:00";
    document.getElementById("cfg-date-display").value = cfg.date?.fullDateDisplay || "";

    const schedItems = cfg.schedule?.items || [];
    const akadItem = schedItems[0] || {};
    const resepsiItem = schedItems[1] || {};
    document.getElementById("cfg-sched-akad-time").value = akadItem.time || "09:00 WIB";
    document.getElementById("cfg-sched-akad-title").value = akadItem.title || "Akad Nikah";
    document.getElementById("cfg-sched-akad-note").value = akadItem.note || "";
    document.getElementById("cfg-sched-resepsi-time").value = resepsiItem.time || "10:00 WIB";
    document.getElementById("cfg-sched-resepsi-title").value = resepsiItem.title || "Resepsi";
    document.getElementById("cfg-sched-resepsi-note").value = resepsiItem.note || "";

    document.getElementById("cfg-ceremony-name").value = cfg.venues?.ceremony?.name || "";
    document.getElementById("cfg-ceremony-address").value = cfg.venues?.ceremony?.address || "";
    document.getElementById("cfg-ceremony-maps").value = cfg.venues?.ceremony?.mapsUrl || "";

    const accounts = cfg.gift?.accounts || [];
    const bcaAcc = accounts.find((a) => a.type === "bca" || /bca/i.test(a.bankName || "")) || accounts[0] || {};
    const danaAcc = accounts.find((a) => a.type === "dana" || /dana/i.test(a.bankName || "")) || accounts[1] || {};
    document.getElementById("cfg-bca-number").value = bcaAcc.accountNumber || "";
    document.getElementById("cfg-bca-holder").value = bcaAcc.accountHolder || "";
    document.getElementById("cfg-dana-number").value = danaAcc.accountNumber || "";
    document.getElementById("cfg-dana-holder").value = danaAcc.accountHolder || "";
    document.getElementById("cfg-gift-recipient").value = cfg.gift?.shippingAddress?.recipient || "";
    document.getElementById("cfg-gift-address").value = cfg.gift?.shippingAddress?.address || "";

    document.getElementById("cfg-raw-json").value = JSON.stringify(cfg, null, 2);

    // Music fields
    const music = cfg.music || {};
    document.getElementById("music-title").value = music.title || "Lagu Pilihan Mempelai (40 Detik)";
    document.getElementById("music-src").value = music.src || "/assets/audio/lagu-undangan-40s.mp3";
    const volPct = Math.round((typeof music.volume === "number" ? music.volume : 0.6) * 100);
    document.getElementById("music-volume").value = String(volPct);
    document.getElementById("music-volume-label").textContent = `${volPct}%`;
    document.getElementById("music-enabled").checked = music.enabled !== false;
    document.getElementById("music-autoplay").checked = music.autoplay !== false;
    const preview = document.getElementById("music-preview-audio");
    if (preview && music.src) preview.src = music.src;
    if (typeof window.__refreshGuestSharePreview === "function") {
      window.__refreshGuestSharePreview(false);
    }
  }

  async function loadAllDashboardData() {
    await Promise.all([loadRsvps(), loadWishes(), loadConfigEditor()]);
  }

  function setupEvents() {
    const loginForm = document.getElementById("login-form");
    const loginStatus = document.getElementById("login-status");

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      loginStatus.className = "status-msg";
      const passcode = document.getElementById("admin-passcode").value;
      try {
        const res = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passcode }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Login gagal");
        adminKey = passcode;
        sessionStorage.setItem(STORAGE_KEY, adminKey);
        showDashboard(true);
        await loadAllDashboardData();
      } catch (err) {
        loginStatus.className = "status-msg err";
        loginStatus.textContent = err.message;
      }
    });

    document.getElementById("logout-btn").addEventListener("click", () => {
      adminKey = "";
      sessionStorage.removeItem(STORAGE_KEY);
      showDashboard(false);
    });

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-tab");
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(`panel-${tab}`).classList.add("active");
      });
    });

    document.getElementById("rsvp-search").addEventListener("input", renderRsvpTable);
    document.getElementById("rsvp-filter").addEventListener("change", renderRsvpTable);
    document.getElementById("refresh-rsvp-btn").addEventListener("click", loadRsvps);
    document.getElementById("refresh-wishes-btn").addEventListener("click", loadWishes);

    // RSVP table actions
    const rsvpStatus = document.getElementById("rsvp-status");
    const wishesStatus = document.getElementById("wishes-status");
    const showTransientStatus = (el, msg, isErr = false) => {
      if (!el) return;
      el.className = isErr ? "status-msg err" : "status-msg ok";
      el.textContent = msg;
      setTimeout(() => (el.className = "status-msg"), 2800);
    };

    document.getElementById("rsvp-tbody").addEventListener("click", async (e) => {
      const row = e.target.closest("tr[data-rsvp-id]");
      if (!row) return;
      const id = row.getAttribute("data-rsvp-id");

      try {
        if (e.target.classList.contains("rsvp-save-btn")) {
          const count = Number(row.querySelector(".rsvp-count-edit").value);
          const attendance = row.querySelector(".rsvp-status-edit").value;
          await apiFetch(`/api/rsvp/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ guest_count: count, attendance }),
          });
          await loadRsvps();
          showTransientStatus(rsvpStatus, "Data kehadiran tamu berhasil diperbarui.");
        } else if (e.target.classList.contains("rsvp-del-btn")) {
          if (!confirm("Hapus data RSVP ini?")) return;
          await apiFetch(`/api/rsvp/${id}`, { method: "DELETE" });
          await loadRsvps();
          showTransientStatus(rsvpStatus, "Data RSVP berhasil dihapus.");
        }
      } catch (err) {
        showTransientStatus(rsvpStatus, err.message || "Gagal memproses data RSVP.", true);
      }
    });

    // Wishes delete
    document.getElementById("wishes-tbody").addEventListener("click", async (e) => {
      if (!e.target.classList.contains("wish-del-btn")) return;
      const row = e.target.closest("tr[data-wish-id]");
      if (!row) return;
      if (!confirm("Hapus ucapan ini?")) return;
      try {
        await apiFetch(`/api/wishes/${row.getAttribute("data-wish-id")}`, { method: "DELETE" });
        await loadWishes();
        showTransientStatus(wishesStatus, "Ucapan berhasil dihapus.");
      } catch (err) {
        showTransientStatus(wishesStatus, err.message || "Gagal menghapus ucapan.", true);
      }
    });

    // Personalized Guest Link & Formal WhatsApp Generator
    const guestInput = document.getElementById("guest-link-name");
    const guestWaNumberInput = document.getElementById("guest-wa-number");
    const guestWaTemplateSelect = document.getElementById("guest-wa-template");
    const guestOut = document.getElementById("guest-link-output");
    const guestWaMsgInput = document.getElementById("guest-wa-message");
    const sendWaBtn = document.getElementById("send-wa-btn");
    const previewGuestBtn = document.getElementById("preview-guest-link-btn");
    const shareStatus = document.getElementById("share-status");
    let waMsgManuallyEdited = false;

    const normalizeWaPhone = (raw) => {
      const digits = String(raw || "").replace(/\D/g, "");
      if (!digits) return "";
      if (digits.startsWith("0")) return `62${digits.slice(1)}`;
      if (digits.startsWith("8")) return `62${digits}`;
      return digits;
    };

    const buildFormalWaMessage = (guestName, link, style) => {
      const cfg = currentConfig || {};
      const couple = cfg.couple || {};
      const dateInfo = cfg.date || {};
      const schedItems = cfg.schedule?.items || [];
      const ceremony = cfg.venues?.ceremony || {};

      const recipient = guestName || "Bapak/Ibu/Saudara/i";
      const brideFull = couple.brideFullName || couple.brideFirstName || "Mempelai Wanita";
      const groomFull = couple.groomFullName || couple.groomFirstName || "Mempelai Pria";
      const dateDisplay = dateInfo.fullDateDisplay || ceremony.date || "";
      const akadTime = schedItems[0]?.time || "09:00 WIB";
      const resepsiTime = schedItems[1]?.time || "10:00 WIB";
      const venueName = ceremony.name || "Kediaman Mempelai Wanita";
      const venueAddr = ceremony.address || "";
      const addrLine = venueAddr ? `\nAlamat       : ${venueAddr}` : "";

      if (style === "kerabat") {
        return [
          `Assalamu'alaikum Warahmatullahi Wabarakatuh.`,
          ``,
          `Kepada Yth.`,
          `*${recipient}*`,
          ``,
          `Dengan penuh kebahagiaan, kami bermaksud mengundang *${recipient}* untuk hadir dan memberikan doa restu pada acara pernikahan kami:`,
          ``,
          `*${groomFull} & ${brideFull}*`,
          ``,
          `Hari/Tanggal : ${dateDisplay}`,
          `Akad Nikah   : ${akadTime}`,
          `Resepsi      : ${resepsiTime}`,
          `Tempat       : ${venueName}${addrLine}`,
          ``,
          `Silakan buka tautan undangan digital berikut untuk melihat detail lengkap serta mengisi ucapan dan daftar hadir:`,
          `${link}`,
          ``,
          `Kehadiran dan doa restu Anda sangat berarti bagi kami. Terima kasih.`,
          `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
          ``,
          `Kami yang berbahagia,`,
          `*${groomFull} & ${brideFull}*`,
        ].join("\n");
      }

      if (style === "rekan") {
        return [
          `Kepada Yth. *${recipient}*,`,
          ``,
          `Dengan hormat, kami mengundang Anda untuk berkenan hadir dalam acara pernikahan kami:`,
          ``,
          `*${groomFull} & ${brideFull}*`,
          `Hari/Tanggal : ${dateDisplay}`,
          `Waktu        : Akad ${akadTime} | Resepsi ${resepsiTime}`,
          `Lokasi       : ${venueName}${venueAddr ? `, ${venueAddr}` : ""}`,
          ``,
          `Tautan undangan dan konfirmasi kehadiran:`,
          `${link}`,
          ``,
          `Atas perhatian, doa restu, dan kehadirannya, kami ucapkan terima kasih.`,
          `Hormat kami, *${groomFull} & ${brideFull}*`,
        ].join("\n");
      }

      return [
        `Assalamu'alaikum Warahmatullahi Wabarakatuh.`,
        ``,
        `Kepada Yth.`,
        `*${recipient}*`,
        `Di Tempat`,
        ``,
        `Dengan memohon rahmat dan ridha Allah SWT, tanpa mengurangi rasa hormat, perkenankan kami mengundang Bapak/Ibu/Saudara/i untuk menghadiri acara pernikahan kami:`,
        ``,
        `*${groomFull} & ${brideFull}*`,
        ``,
        `Yang insyaallah akan dilaksanakan pada:`,
        `Hari/Tanggal : ${dateDisplay}`,
        `Akad Nikah   : ${akadTime}`,
        `Resepsi      : ${resepsiTime}`,
        `Tempat       : ${venueName}${addrLine}`,
        ``,
        `Informasi lengkap undangan serta konfirmasi kehadiran dapat diakses melalui tautan berikut:`,
        `${link}`,
        ``,
        `Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir dan memberikan doa restu.`,
        ``,
        `Atas perhatian dan kehadirannya, kami ucapkan terima kasih.`,
        `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
        ``,
        `Hormat kami,`,
        `*${groomFull} & ${brideFull}* beserta Keluarga`,
      ].join("\n");
    };

    const syncWaSendHref = () => {
      if (!sendWaBtn || !guestWaMsgInput) return;
      const phone = normalizeWaPhone(guestWaNumberInput ? guestWaNumberInput.value : "");
      const text = guestWaMsgInput.value || "";
      const encoded = encodeURIComponent(text);
      sendWaBtn.href = phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    };

    const updateGuestLink = (forceRegenMessage = false) => {
      const cfgBase = (currentConfig?.meta?.invitationBaseUrl || "").trim().replace(/\/+$/, "");
      const origin = cfgBase || window.location.origin;
      const name = guestInput.value.trim();
      const link = name ? `${origin}/?guest=${encodeURIComponent(name)}` : `${origin}/`;
      guestOut.value = link;
      if (previewGuestBtn) previewGuestBtn.href = link;
      if (guestWaMsgInput && (forceRegenMessage || !waMsgManuallyEdited)) {
        const style = guestWaTemplateSelect ? guestWaTemplateSelect.value : "formal";
        guestWaMsgInput.value = buildFormalWaMessage(name, link, style);
      }
      syncWaSendHref();
    };

    window.__refreshGuestSharePreview = (force = false) => updateGuestLink(force);

    guestInput.addEventListener("input", () => updateGuestLink(false));
    if (guestWaNumberInput) guestWaNumberInput.addEventListener("input", syncWaSendHref);
    if (guestWaTemplateSelect) {
      guestWaTemplateSelect.addEventListener("change", () => {
        waMsgManuallyEdited = false;
        updateGuestLink(true);
      });
    }
    if (guestWaMsgInput) {
      guestWaMsgInput.addEventListener("input", () => {
        waMsgManuallyEdited = true;
        syncWaSendHref();
      });
    }
    updateGuestLink(true);

    const copyTextSafely = async (txt, msg) => {
      try {
        await navigator.clipboard.writeText(txt);
      } catch {
        const tmp = document.createElement("textarea");
        tmp.value = txt;
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand("copy");
        document.body.removeChild(tmp);
      }
      shareStatus.className = "status-msg ok";
      shareStatus.textContent = msg;
      setTimeout(() => (shareStatus.className = "status-msg"), 2400);
    };

    const copyWaBtn = document.getElementById("copy-guest-wa-btn");
    if (copyWaBtn) {
      copyWaBtn.addEventListener("click", () => {
        copyTextSafely(guestWaMsgInput.value, "Pesan undangan formal + tautan berhasil disalin!");
      });
    }

    document.getElementById("copy-guest-link-btn").addEventListener("click", () => {
      copyTextSafely(guestOut.value, "Tautan undangan berhasil disalin!");
    });

    const regenBtn = document.getElementById("regen-wa-msg-btn");
    if (regenBtn) {
      regenBtn.addEventListener("click", () => {
        waMsgManuallyEdited = false;
        updateGuestLink(true);
        shareStatus.className = "status-msg ok";
        shareStatus.textContent = "Teks undangan formal dibuat ulang dari data undangan terbaru.";
        setTimeout(() => (shareStatus.className = "status-msg"), 2000);
      });
    }

    // Music management
    const musicVolInput = document.getElementById("music-volume");
    const musicVolLabel = document.getElementById("music-volume-label");
    const musicStatus = document.getElementById("music-status");
    musicVolInput.addEventListener("input", () => {
      musicVolLabel.textContent = `${musicVolInput.value}%`;
    });

    document.getElementById("save-music-btn").addEventListener("click", async () => {
      if (!currentConfig) return;
      musicStatus.className = "status-msg";
      const updated = JSON.parse(JSON.stringify(currentConfig));
      updated.music = {
        enabled: document.getElementById("music-enabled").checked,
        autoplay: document.getElementById("music-autoplay").checked,
        title: document.getElementById("music-title").value.trim() || "Lagu Pilihan Mempelai (40 Detik)",
        src: document.getElementById("music-src").value.trim() || "/assets/audio/lagu-undangan-40s.mp3",
        volume: Number(musicVolInput.value) / 100,
      };
      try {
        await apiFetch("/api/config", { method: "PUT", body: JSON.stringify(updated) });
        await loadConfigEditor();
        musicStatus.className = "status-msg ok";
        musicStatus.textContent = "Pengaturan musik berhasil disimpan!";
      } catch (err) {
        musicStatus.className = "status-msg err";
        musicStatus.textContent = err.message;
      }
    });

    document.getElementById("reset-music-btn").addEventListener("click", async () => {
      if (!currentConfig) return;
      musicStatus.className = "status-msg";
      const updated = JSON.parse(JSON.stringify(currentConfig));
      updated.music = {
        enabled: true,
        autoplay: true,
        title: "Lagu Pilihan Mempelai (40 Detik)",
        src: "/assets/audio/lagu-undangan-40s.mp3",
        volume: 0.6,
      };
      try {
        await apiFetch("/api/config", { method: "PUT", body: JSON.stringify(updated) });
        await loadConfigEditor();
        musicStatus.className = "status-msg ok";
        musicStatus.textContent = "Musik dikembalikan ke lagu romantis bawaan.";
      } catch (err) {
        musicStatus.className = "status-msg err";
        musicStatus.textContent = err.message;
      }
    });

    document.getElementById("upload-music-btn").addEventListener("click", async () => {
      const fileInput = document.getElementById("music-upload-file");
      const titleInput = document.getElementById("music-upload-title");
      musicStatus.className = "status-msg";
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        musicStatus.className = "status-msg err";
        musicStatus.textContent = "Pilih file audio terlebih dahulu.";
        return;
      }
      const btn = document.getElementById("upload-music-btn");
      btn.disabled = true;
      btn.textContent = "Mengunggah...";
      try {
        const res = await fetch("/api/admin/upload-music", {
          method: "POST",
          headers: {
            "X-Admin-Key": adminKey,
            "X-Filename": encodeURIComponent(file.name),
            "X-Music-Title": encodeURIComponent(titleInput.value.trim()),
          },
          body: file,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal mengunggah musik");
        fileInput.value = "";
        titleInput.value = "";
        await loadConfigEditor();
        musicStatus.className = "status-msg ok";
        musicStatus.textContent = `Berhasil mengunggah "${data.music.title}" dan menerapkannya ke undangan!`;
      } catch (err) {
        musicStatus.className = "status-msg err";
        musicStatus.textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = "Unggah & Terapkan Musik";
      }
    });

    // HD Photo upload without compression
    document.getElementById("upload-photo-btn").addEventListener("click", async () => {
      const fileInput = document.getElementById("photo-upload-file");
      const slot = document.getElementById("photo-slot").value;
      const caption = document.getElementById("photo-caption").value.trim();
      const orientation = document.getElementById("photo-orientation").value;
      const photoStatus = document.getElementById("photo-status");
      photoStatus.className = "status-msg";

      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        photoStatus.className = "status-msg err";
        photoStatus.textContent = "Pilih file foto terlebih dahulu.";
        return;
      }

      const btn = document.getElementById("upload-photo-btn");
      btn.disabled = true;
      btn.textContent = "Mengunggah Foto HD...";
      try {
        const res = await fetch("/api/admin/upload-image", {
          method: "POST",
          headers: {
            "X-Admin-Key": adminKey,
            "X-Filename": encodeURIComponent(file.name),
            "X-Target-Slot": encodeURIComponent(slot),
            "X-Image-Caption": encodeURIComponent(caption),
            "X-Image-Orientation": encodeURIComponent(orientation),
          },
          body: file,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal mengunggah foto.");
        fileInput.value = "";
        document.getElementById("photo-caption").value = "";
        await loadConfigEditor();
        photoStatus.className = "status-msg ok";
        photoStatus.textContent = `Foto HD berhasil disimpan tanpa kompresi (${data.src})!`;
      } catch (err) {
        photoStatus.className = "status-msg err";
        photoStatus.textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = "Unggah Foto HD";
      }
    });

    // Auto-sync date display & page title when editing couple names / date
    const eventDateInput = document.getElementById("cfg-event-date");
    const eventTimeInput = document.getElementById("cfg-event-time");
    const dateDisplayInput = document.getElementById("cfg-date-display");
    const brideFullInput = document.getElementById("cfg-bride-full");
    const groomFullInput = document.getElementById("cfg-groom-full");
    const pageTitleInput = document.getElementById("cfg-page-title");
    if (eventDateInput && dateDisplayInput) {
      eventDateInput.addEventListener("change", () => {
        const formatted = formatIdDateDisplay(eventDateInput.value, true);
        if (formatted) dateDisplayInput.value = formatted;
      });
    }
    const syncAutoPageTitle = () => {
      if (!pageTitleInput || !brideFullInput || !groomFullInput) return;
      const curTitle = pageTitleInput.value.trim();
      if (!curTitle || /^Pernikahan\s+/i.test(curTitle)) {
        const b = brideFullInput.value.trim();
        const g = groomFullInput.value.trim();
        if (b && g) pageTitleInput.value = `Pernikahan ${g} & ${b}`;
      }
    };
    if (brideFullInput) brideFullInput.addEventListener("input", syncAutoPageTitle);
    if (groomFullInput) groomFullInput.addEventListener("input", syncAutoPageTitle);

    // Save Config
    const cfgStatus = document.getElementById("cfg-status");
    document.getElementById("save-quick-cfg-btn").addEventListener("click", async () => {
      if (!currentConfig) return;
      cfgStatus.className = "status-msg";
      const updated = JSON.parse(JSON.stringify(currentConfig));
      const extractInitial = (name, fallback) => {
        const m = String(name || "").trim().match(/[A-Za-zÀ-ÖØ-öø-ÿ]/);
        return m ? m[0].toUpperCase() : fallback;
      };

      updated.meta = updated.meta || {};
      const pageTitleVal = document.getElementById("cfg-page-title").value.trim();
      if (pageTitleVal) updated.meta.pageTitle = pageTitleVal;
      const newPassInput = document.getElementById("cfg-new-passcode");
      const newPassVal = newPassInput ? newPassInput.value.trim() : "";
      if (newPassVal) {
        if (newPassVal.length < 6) {
          cfgStatus.className = "status-msg err";
          cfgStatus.textContent = "Kata sandi admin baru minimal 6 karakter.";
          return;
        }
        updated.meta.adminPasscode = newPassVal;
      }

      updated.couple = updated.couple || {};
      updated.couple.brideFirstName = document.getElementById("cfg-bride-first").value.trim();
      updated.couple.brideFullName = document.getElementById("cfg-bride-full").value.trim();
      updated.couple.groomFirstName = document.getElementById("cfg-groom-first").value.trim();
      updated.couple.groomFullName = document.getElementById("cfg-groom-full").value.trim();
      updated.couple.monogramLeft = extractInitial(
        updated.couple.groomFirstName || updated.couple.groomFullName,
        updated.couple.monogramLeft || "W"
      );
      updated.couple.monogramRight = extractInitial(
        updated.couple.brideFirstName || updated.couple.brideFullName,
        updated.couple.monogramRight || "D"
      );

      updated.entourage = updated.entourage || {};
      updated.entourage.brideParents = updated.entourage.brideParents || { label: "Orang Tua Mempelai Wanita" };
      updated.entourage.brideParents.father = document.getElementById("cfg-bride-father").value.trim();
      updated.entourage.brideParents.mother = document.getElementById("cfg-bride-mother").value.trim();
      updated.entourage.groomParents = updated.entourage.groomParents || { label: "Orang Tua Mempelai Pria" };
      updated.entourage.groomParents.father = document.getElementById("cfg-groom-father").value.trim();
      updated.entourage.groomParents.mother = document.getElementById("cfg-groom-mother").value.trim();

      updated.date = updated.date || {};
      const pickedDate = (eventDateInput && eventDateInput.value) || "";
      const pickedTime = (eventTimeInput && eventTimeInput.value) || "09:00";
      if (/^\d{4}-\d{2}-\d{2}$/.test(pickedDate)) {
        const [yr, mo, dy] = pickedDate.split("-");
        const mIdx = Math.max(0, Math.min(11, Number(mo) - 1));
        updated.date.month = ID_MONTHS_SHORT[mIdx];
        updated.date.day = String(Number(dy)).padStart(2, "0");
        updated.date.year = yr;
        updated.date.isoDate = `${pickedDate}T${pickedTime}:00+07:00`;
        const shortNoWeekday = formatIdDateDisplay(pickedDate, false);
        const lastChap = (updated.loveStory?.chapters || [])[4];
        if (lastChap && lastChap.key === "the_wedding" && shortNoWeekday) {
          lastChap.date = shortNoWeekday;
        }
      }
      updated.date.fullDateDisplay = dateDisplayInput.value.trim() || formatIdDateDisplay(pickedDate, true) || updated.date.fullDateDisplay;

      updated.schedule = updated.schedule || {};
      updated.schedule.items = [
        {
          time: document.getElementById("cfg-sched-akad-time").value.trim() || "09:00 WIB",
          title: document.getElementById("cfg-sched-akad-title").value.trim() || "Akad Nikah",
          note: document.getElementById("cfg-sched-akad-note").value.trim(),
        },
        {
          time: document.getElementById("cfg-sched-resepsi-time").value.trim() || "10:00 WIB",
          title: document.getElementById("cfg-sched-resepsi-title").value.trim() || "Resepsi",
          note: document.getElementById("cfg-sched-resepsi-note").value.trim(),
        },
      ];

      updated.venues = updated.venues || {};
      updated.venues.ceremony = updated.venues.ceremony || {};
      updated.venues.ceremony.name = document.getElementById("cfg-ceremony-name").value.trim();
      updated.venues.ceremony.address = document.getElementById("cfg-ceremony-address").value.trim();
      updated.venues.ceremony.mapsUrl = document.getElementById("cfg-ceremony-maps").value.trim();
      if (updated.date.fullDateDisplay) {
        updated.venues.ceremony.date = updated.date.fullDateDisplay;
      }

      updated.gift = updated.gift || {};
      updated.gift.accounts = [
        {
          bankName: "Bank BCA",
          type: "bca",
          accountNumber: document.getElementById("cfg-bca-number").value.trim(),
          accountHolder: document.getElementById("cfg-bca-holder").value.trim(),
        },
        {
          bankName: "DANA",
          type: "dana",
          accountNumber: document.getElementById("cfg-dana-number").value.trim(),
          accountHolder: document.getElementById("cfg-dana-holder").value.trim(),
        },
      ];
      updated.gift.shippingAddress = updated.gift.shippingAddress || {};
      updated.gift.shippingAddress.recipient = document.getElementById("cfg-gift-recipient").value.trim();
      updated.gift.shippingAddress.address = document.getElementById("cfg-gift-address").value.trim();

      try {
        await apiFetch("/api/config", { method: "PUT", body: JSON.stringify(updated) });
        if (newPassVal) {
          adminKey = newPassVal;
          sessionStorage.setItem(STORAGE_KEY, adminKey);
          if (newPassInput) newPassInput.value = "";
        }
        await loadConfigEditor();
        cfgStatus.className = "status-msg ok";
        cfgStatus.textContent = newPassVal
          ? "Perubahan & kata sandi admin baru berhasil disimpan!"
          : "Perubahan berhasil disimpan! Strip tanggal, hitung mundur, jadwal, lokasi & rekening sudah tersinkron.";
      } catch (err) {
        cfgStatus.className = "status-msg err";
        cfgStatus.textContent = err.message;
      }
    });

    document.getElementById("save-raw-cfg-btn").addEventListener("click", async () => {
      cfgStatus.className = "status-msg";
      try {
        const parsed = JSON.parse(document.getElementById("cfg-raw-json").value);
        await apiFetch("/api/config", { method: "PUT", body: JSON.stringify(parsed) });
        await loadConfigEditor();
        cfgStatus.className = "status-msg ok";
        cfgStatus.textContent = "Seluruh data JSON undangan berhasil diperbarui!";
      } catch (err) {
        cfgStatus.className = "status-msg err";
        cfgStatus.textContent = "Format JSON tidak valid atau gagal menyimpan: " + err.message;
      }
    });
  }

  async function init() {
    setupEvents();
    if (adminKey) {
      try {
        showDashboard(true);
        await loadAllDashboardData();
      } catch {
        adminKey = "";
        sessionStorage.removeItem(STORAGE_KEY);
        showDashboard(false);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
