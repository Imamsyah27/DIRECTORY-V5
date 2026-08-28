/**
 * ====================================================================
 * PRODUK — Supabase (tabel `products`)
 * ====================================================================
 * Struktur: Kategori (Akun 10 BOX / Akun 9 BOX) x Dashboard (BEM/LEM/SEM)
 * Setiap kategori+dashboard bisa berisi banyak "produk" (contoh: batch
 * "NEW BEM VOL 2" dengan kapasitas 100 akun). Tiap produk mencatat:
 * - jumlah_akun   : kapasitas total akun dalam produk tsb
 * - terpakai      : jumlah akun yang sudah dipakai (mis. 24/100)
 * - daftar_error  : daftar tagar/nomor akun yang error (satu per baris)
 * - isi_ulang     : null = belum diputuskan, true = diisi ulang,
 *                   false = tidak diisi ulang (hanya relevan saat penuh)
 * ====================================================================
 */

let currentKategoriProduk = "10BOX";
let currentDashboardProduk = "BEM";

/* ---------------- Status & Helper ---------------- */

function getProdukStatus(item) {
    const total = item.jumlah_akun || 0;
    const used = item.terpakai || 0;

    if (total > 0 && used >= total) {
        if (item.isi_ulang === true) {
            return { label: "Diisi Ulang", badgeClass: "badge-done", icon: "✅", barClass: "done", full: true, decided: true };
        }
        if (item.isi_ulang === false) {
            return { label: "Tidak Diisi Ulang", badgeClass: "badge-archived", icon: "🚫", barClass: "done", full: true, decided: true };
        }
        return { label: "Menunggu Keputusan", badgeClass: "badge-danger", icon: "🔴", barClass: "warn", full: true, decided: false };
    }

    const ratio = total > 0 ? used / total : 0;
    if (ratio >= 0.8) {
        return { label: "Mendekati Limit", badgeClass: "badge-warn", icon: "⚠️", barClass: "warn", full: false, decided: false };
    }
    return { label: "Tersedia", badgeClass: "badge-proses", icon: "⏳", barClass: "ok", full: false, decided: false };
}

/* ---------------- Load & Render ---------------- */

async function loadProduk() {
    const loadingState = document.getElementById("produkLoadingState");
    const emptyState = document.getElementById("produkEmptyState");
    const tableBody = document.getElementById("produkTableBody");

    if (!tableBody) return;

    loadingState.style.display = "flex";
    emptyState.style.display = "none";
    tableBody.innerHTML = "";

    const kategoriLabel = currentKategoriProduk === "10BOX" ? "Akun 10 BOX" : "Akun 9 BOX";
    document.getElementById("produkPanelLabel").innerHTML = `${kategoriLabel} &middot; ${currentDashboardProduk}`;

    const { data, error } = await supabaseClient
        .from("products")
        .select("*")
        .eq("kategori", currentKategoriProduk)
        .eq("dashboard", currentDashboardProduk)
        .order("id", { ascending: true });

    loadingState.style.display = "none";

    if (error) {
        console.error(error);
        showToast("Gagal memuat data produk", "danger");
        return;
    }

    const list = data || [];

    updateProdukStats();

    if (list.length === 0) {
        emptyState.style.display = "flex";
        return;
    }

    tableBody.innerHTML = list.map((item, i) => renderProdukRow(item, i)).join("");

    filterProdukTable();
}

function renderProdukRow(item, i) {
    const total = item.jumlah_akun || 0;
    const used = item.terpakai || 0;
    const percent = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
    const status = getProdukStatus(item);

    const errorList = (item.daftar_error || "")
        .split("\n")
        .map(s => s.trim())
        .filter(Boolean);

    const errorHtml = errorList.length > 0
        ? `<div class="error-list-box">${errorList.map(e => escapeHtml(e)).join("<br>")}</div>`
        : `<span style="color:var(--text-muted); font-size:12.5px;">Tidak ada</span>`;

    let decisionBtn = "";
    if (status.full && !status.decided) {
        decisionBtn = `<button type="button" class="btn btn-danger" style="padding:9px 12px; font-size:12px;" onclick="openProdukDecision(${item.id})">⚠️ Tentukan Keputusan</button>`;
    } else if (status.full && status.decided) {
        decisionBtn = `<button type="button" class="btn btn-outline" style="padding:9px 12px; font-size:12px;" onclick="openProdukDecision(${item.id})">🔁 Ubah Keputusan</button>`;
    }

    const tagarParsed = parseTagarList(item.list_tagar);
    const tagarBtnClass = tagarParsed.duplicateCount > 0 ? "btn-danger" : "btn-outline";
    const tagarBtnLabel = tagarParsed.total > 0
        ? `🏷️ ${tagarParsed.total} Tagar${tagarParsed.duplicateCount > 0 ? " ⚠️" : ""}`
        : "🏷️ Isi List Tagar";
    const tagarBtn = `<button type="button" class="btn ${tagarBtnClass}" style="padding:9px 12px; font-size:12px;" onclick="openTagarListModal(${item.id})" title="Kelola List Tagar Akun">${tagarBtnLabel}</button>`;

    return `
        <tr>
            <td data-label="No">${i + 1}</td>
            <td data-label="Nama Produk"><span class="customer-order-num">${i + 1}</span><span class="customer-name">${escapeHtml(item.nama_produk)}</span></td>
            <td data-label="Kapasitas" class="progress-cell">
                <div class="progress-text">${used}/${total}</div>
                <div class="progress-track"><div class="progress-fill ${status.barClass}" style="width:${percent}%;"></div></div>
            </td>
            <td data-label="Tagar Error">${errorHtml}</td>
            <td data-label="Keterangan"><span class="badge ${status.badgeClass}">${status.icon} ${escapeHtml(status.label)}</span></td>
            <td data-label="Aksi">
                <div class="actions-cell">
                    ${decisionBtn}
                    ${tagarBtn}
                    <button type="button" class="btn btn-ghost btn-icon" onclick="editProdukModal(${item.id})" title="Edit Produk">✏️</button>
                    <button type="button" class="btn btn-danger btn-icon" onclick="deleteProduk(${item.id})" title="Hapus Produk">🗑</button>
                </div>
            </td>
        </tr>`;
}

async function updateProdukStats() {
    const { data, error } = await supabaseClient.from("products").select("*");
    if (error || !data) return;

    const total = data.length;
    const totalTerpakai = data.reduce((sum, x) => sum + (x.terpakai || 0), 0);
    const menunggu = data.filter(x => x.jumlah_akun > 0 && x.terpakai >= x.jumlah_akun && x.isi_ulang === null).length;
    const selesai = data.filter(x => x.jumlah_akun > 0 && x.terpakai >= x.jumlah_akun && x.isi_ulang !== null).length;

    document.getElementById("produkTotal").innerText = total;
    document.getElementById("produkTerpakai").innerText = totalTerpakai;
    document.getElementById("produkMenunggu").innerText = menunggu;
    document.getElementById("produkSelesai").innerText = selesai;
}

/* ---------------- Search ---------------- */

function filterProdukTable() {
    const searchInput = document.getElementById("produkSearchInput");
    if (!searchInput) return;

    const value = searchInput.value.toLowerCase();
    const rows = document.querySelectorAll("#produkTableBody tr");
    let visibleCount = 0;

    rows.forEach(row => {
        const text = row.innerText.toLowerCase();
        const match = text.includes(value);
        row.style.display = match ? "" : "none";
        if (match) visibleCount++;
    });

    const emptyState = document.getElementById("produkEmptyState");
    if (emptyState && rows.length > 0) {
        emptyState.style.display = (visibleCount === 0) ? "flex" : "none";
    }
}

/* ---------------- Tambah Produk ---------------- */

async function handleAddProduk() {
    const namaInput = document.getElementById("produkNama");
    const jumlahInput = document.getElementById("produkJumlah");

    const nama = namaInput.value.trim();
    const jumlah = parseInt(jumlahInput.value);

    if (!nama || !jumlah || jumlah < 1) {
        showToast("Lengkapi nama produk dan jumlah akun", "danger");
        return;
    }

    const { error } = await supabaseClient
        .from("products")
        .insert([{
            kategori: currentKategoriProduk,
            dashboard: currentDashboardProduk,
            nama_produk: nama,
            jumlah_akun: jumlah,
            terpakai: 0,
            daftar_error: "",
            isi_ulang: null,
            keterangan: ""
        }]);

    if (error) {
        console.error(error);
        showToast("Gagal menambahkan produk", "danger");
        return;
    }

    namaInput.value = "";
    jumlahInput.value = "";

    showToast("Produk baru berhasil ditambahkan", "success");
    loadProduk();
}

/* ---------------- Edit Produk ---------------- */

async function editProdukModal(id) {
    const { data, error } = await supabaseClient
        .from("products")
        .select("*")
        .eq("id", id)
        .single();

    if (error || !data) {
        showToast("Gagal memuat data produk", "danger");
        return;
    }

    openEditProdukModal(data, async ({ nama, jumlah, terpakai, errorText }) => {
        if (terpakai > jumlah) {
            showToast("Akun terpakai tidak boleh melebihi kapasitas", "danger");
            return;
        }

        // Jika kapasitas direvisi sehingga tidak lagi penuh, reset keputusan isi ulang
        let isiUlang = data.isi_ulang;
        if (terpakai < jumlah) isiUlang = null;

        const { error: updateError } = await supabaseClient
            .from("products")
            .update({
                nama_produk: nama,
                jumlah_akun: jumlah,
                terpakai: terpakai,
                daftar_error: errorText,
                isi_ulang: isiUlang
            })
            .eq("id", id);

        if (updateError) {
            console.error(updateError);
            showToast("Gagal menyimpan perubahan produk", "danger");
            return;
        }

        loadProduk();
        showToast("Perubahan produk disimpan", "success");
    });
}

function openEditProdukModal(produk, onSave) {
    modalBox.innerHTML = `
        <div class="modal-icon info">✏️</div>
        <div class="modal-title">Edit Produk</div>
        <div class="modal-form">
            <div class="field">
                <label for="editProdukNama">Nama Produk / Batch</label>
                <input type="text" id="editProdukNama" value="${escapeHtml(produk.nama_produk)}">
            </div>
            <div class="field">
                <label for="editProdukJumlah">Jumlah Akun (Kapasitas)</label>
                <input type="number" id="editProdukJumlah" min="1" value="${escapeHtml(produk.jumlah_akun)}">
            </div>
            <div class="field">
                <label for="editProdukTerpakai">Akun Sudah Terpakai</label>
                <input type="number" id="editProdukTerpakai" min="0" value="${escapeHtml(produk.terpakai)}">
            </div>
            <div class="field">
                <label for="editProdukError">Daftar Tagar/Nomor Akun Error (satu per baris)</label>
                <textarea id="editProdukError" rows="4" placeholder="cth.&#10;#tagar01&#10;#tagar07">${escapeHtml(produk.daftar_error || "")}</textarea>
            </div>
        </div>
        <div class="modal-actions">
            <button type="button" class="btn btn-ghost" id="modalCancelBtn">Batal</button>
            <button type="button" class="btn btn-primary" id="modalSaveBtn">Simpan Perubahan</button>
        </div>
    `;

    modalOverlay.classList.add("show");

    document.getElementById("modalCancelBtn").addEventListener("click", closeModal);
    document.getElementById("modalSaveBtn").addEventListener("click", () => {
        const nama = document.getElementById("editProdukNama").value.trim();
        const jumlah = parseInt(document.getElementById("editProdukJumlah").value);
        const terpakai = parseInt(document.getElementById("editProdukTerpakai").value);
        const errorText = document.getElementById("editProdukError").value.trim();

        if (!nama || !jumlah || jumlah < 1 || isNaN(terpakai) || terpakai < 0) {
            showToast("Lengkapi semua data dengan benar", "danger");
            return;
        }

        onSave({ nama, jumlah, terpakai, errorText });
        closeModal();
    });
}

/* ---------------- Hapus Produk ---------------- */

function deleteProduk(id) {
    openConfirmModal({
        icon: "🗑",
        iconClass: "danger",
        title: "Hapus Produk?",
        body: "Tindakan ini akan menghapus data produk secara permanen dan tidak dapat dibatalkan.",
        confirmText: "Ya, Hapus",
        confirmClass: "btn-danger",
        onConfirm: async () => {
            const { error } = await supabaseClient.from("products").delete().eq("id", id);
            if (error) {
                console.error(error);
                showToast("Gagal menghapus produk", "danger");
                return;
            }
            loadProduk();
            showToast("Produk berhasil dihapus", "danger");
        }
    });
}

/* ---------------- Keputusan Isi Ulang (saat 100/100) ---------------- */
/**
 * Alur 2 langkah sesuai permintaan: (1) centang kotak konfirmasi lalu
 * pilih Isi Ulang / Tidak Diisi Ulang, (2) konfirmasi ulang di modal
 * kedua sebelum keputusan benar-benar disimpan ke database.
 */
async function openProdukDecision(id) {
    const { data, error } = await supabaseClient
        .from("products")
        .select("*")
        .eq("id", id)
        .single();

    if (error || !data) {
        showToast("Gagal memuat data produk", "danger");
        return;
    }

    if (!(data.jumlah_akun > 0 && data.terpakai >= data.jumlah_akun)) {
        showToast("Produk belum mencapai kapasitas penuh", "danger");
        return;
    }

    modalBox.innerHTML = `
        <div class="modal-icon danger">🔴</div>
        <div class="modal-title">Kapasitas Produk Penuh</div>
        <div class="modal-body">
            Produk <b>${escapeHtml(data.nama_produk)}</b> sudah mencapai <b>${data.terpakai}/${data.jumlah_akun}</b> akun.
            Tentukan apakah produk ini akan <b>diisi ulang</b> atau <b>tidak diisi ulang</b>.
        </div>
        <label class="decision-confirm-row" for="decisionConfirmCheck">
            <input type="checkbox" id="decisionConfirmCheck">
            <span>Saya yakin dengan keputusan yang akan saya pilih</span>
        </label>
        <div class="modal-actions" style="margin-top:14px;">
            <button type="button" class="btn btn-danger" id="decisionNoBtn" disabled>🚫 Tidak Diisi Ulang</button>
            <button type="button" class="btn btn-success" id="decisionYesBtn" disabled>🔄 Isi Ulang</button>
        </div>
        <button type="button" class="btn btn-ghost" id="modalCancelBtn" style="width:100%; margin-top:10px;">Batal</button>
    `;

    modalOverlay.classList.add("show");

    const checkbox = document.getElementById("decisionConfirmCheck");
    const yesBtn = document.getElementById("decisionYesBtn");
    const noBtn = document.getElementById("decisionNoBtn");

    checkbox.addEventListener("change", () => {
        yesBtn.disabled = !checkbox.checked;
        noBtn.disabled = !checkbox.checked;
    });

    document.getElementById("modalCancelBtn").addEventListener("click", closeModal);

    yesBtn.addEventListener("click", () => {
        closeModal();
        confirmProdukDecision(data, true);
    });

    noBtn.addEventListener("click", () => {
        closeModal();
        confirmProdukDecision(data, false);
    });
}

function confirmProdukDecision(produk, isiUlang) {
    openConfirmModal({
        icon: isiUlang ? "🔄" : "🚫",
        iconClass: isiUlang ? "success" : "danger",
        title: "Konfirmasi Ulang Keputusan",
        body: `Anda memilih <b>${isiUlang ? "Isi Ulang" : "Tidak Diisi Ulang"}</b> untuk produk <b>${escapeHtml(produk.nama_produk)}</b>. Pastikan keputusan ini sudah benar sebelum disimpan.`,
        confirmText: "Ya, Simpan Keputusan",
        confirmClass: isiUlang ? "btn-success" : "btn-danger",
        onConfirm: async () => {
            const keterangan = isiUlang ? "Akun diisi ulang" : "Akun tidak diisi ulang";

            const { error } = await supabaseClient
                .from("products")
                .update({ isi_ulang: isiUlang, keterangan: keterangan })
                .eq("id", produk.id);

            if (error) {
                console.error(error);
                showToast("Gagal menyimpan keputusan", "danger");
                return;
            }

            loadProduk();
            showToast(`Keputusan disimpan: ${keterangan}`, isiUlang ? "success" : "danger");
        }
    });
}

/* ---------------- List Tagar Akun (per produk) ---------------- */
/**
 * Daftar tagar akun TIDAK ditampilkan langsung di tabel — hanya angka
 * ringkasannya. Detail penuh (input, hitung otomatis, deteksi duplikat,
 * salin semua) baru muncul saat tombol "🏷️" di baris produk diklik.
 * Duplikat dicek hanya di dalam list milik produk itu sendiri (bukan
 * lintas produk lain), sesuai case-insensitive & baris kosong diabaikan.
 */

/**
 * Memecah teks textarea (satu tagar per baris) menjadi statistik:
 * total baris terisi, jumlah tagar unik, jumlah baris duplikat, dan
 * rincian tagar mana saja yang duplikat beserta berapa kali muncul.
 */
function parseTagarList(rawText) {
    const lines = (rawText || "")
        .split("\n")
        .map(s => s.trim())
        .filter(Boolean);

    const countMap = new Map();
    const firstSeen = new Map();

    lines.forEach(t => {
        const key = t.toLowerCase();
        countMap.set(key, (countMap.get(key) || 0) + 1);
        if (!firstSeen.has(key)) firstSeen.set(key, t);
    });

    const duplicates = [];
    countMap.forEach((count, key) => {
        if (count > 1) duplicates.push({ tagar: firstSeen.get(key), count });
    });
    duplicates.sort((a, b) => b.count - a.count);

    return {
        list: lines,
        total: lines.length,
        uniqueCount: countMap.size,
        duplicateCount: lines.length - countMap.size,
        duplicates
    };
}

async function openTagarListModal(id) {
    const { data, error } = await supabaseClient
        .from("products")
        .select("*")
        .eq("id", id)
        .single();

    if (error || !data) {
        showToast("Gagal memuat data produk", "danger");
        return;
    }

    modalBox.innerHTML = `
        <div class="modal-icon info">🏷️</div>
        <div class="modal-title">List Tagar Akun</div>
        <div class="modal-body" style="margin-bottom:14px;">
            Produk: <b>${escapeHtml(data.nama_produk)}</b>. Masukkan atau tempel daftar tagar akun, satu tagar per baris. Ini bersifat opsional dan bisa diisi kapan saja. Jumlah &amp; duplikat dihitung otomatis.
        </div>
        <div class="field" style="margin-bottom:12px;">
            <label for="tagarListInput">Daftar Tagar Akun (satu per baris)</label>
            <textarea id="tagarListInput" rows="9" placeholder="cth.&#10;#akun01&#10;#akun02&#10;#akun03">${escapeHtml(data.list_tagar || "")}</textarea>
        </div>
        <div class="tagar-stats-row">
            <span class="chip chip-info" id="tagarStatTotal">Total Tagar: 0</span>
            <span class="chip chip-success" id="tagarStatDuplikat">Tidak Ada Duplikat</span>
        </div>
        <div id="tagarDuplikatBox"></div>
        <div class="modal-actions" style="margin-top:16px;">
            <button type="button" class="btn btn-outline" id="copyTagarListBtn">📋 Salin Semua Tagar</button>
            <button type="button" class="btn btn-primary" id="saveTagarListBtn">💾 Simpan List</button>
        </div>
        <button type="button" class="btn btn-ghost" id="modalCancelBtn" style="width:100%; margin-top:10px;">Tutup</button>
    `;

    modalOverlay.classList.add("show");

    const textarea = document.getElementById("tagarListInput");
    textarea.addEventListener("input", updateTagarStatsUI);
    updateTagarStatsUI();

    document.getElementById("modalCancelBtn").addEventListener("click", closeModal);

    document.getElementById("copyTagarListBtn").addEventListener("click", async () => {
        const parsed = parseTagarList(textarea.value);
        if (parsed.total === 0) {
            showToast("Belum ada tagar untuk disalin", "danger");
            return;
        }
        try {
            await navigator.clipboard.writeText(parsed.list.join("\n"));
            showToast(`${parsed.total} tagar berhasil disalin`, "success");
        } catch (err) {
            console.error(err);
            showToast("Gagal menyalin tagar", "danger");
        }
    });

    document.getElementById("saveTagarListBtn").addEventListener("click", async () => {
        const { error: updateError } = await supabaseClient
            .from("products")
            .update({ list_tagar: textarea.value.trim() })
            .eq("id", id);

        if (updateError) {
            console.error(updateError);
            showToast("Gagal menyimpan list tagar", "danger");
            return;
        }

        showToast("List tagar berhasil disimpan", "success");
        closeModal();
        loadProduk();
    });
}

function updateTagarStatsUI() {
    const textarea = document.getElementById("tagarListInput");
    if (!textarea) return;

    const parsed = parseTagarList(textarea.value);

    document.getElementById("tagarStatTotal").innerText = `Total Tagar: ${parsed.total}`;

    const dupEl = document.getElementById("tagarStatDuplikat");
    if (parsed.duplicateCount > 0) {
        dupEl.className = "chip chip-danger";
        dupEl.innerText = `⚠️ ${parsed.duplicateCount} Baris Duplikat`;
    } else {
        dupEl.className = "chip chip-success";
        dupEl.innerText = "✅ Tidak Ada Duplikat";
    }

    const box = document.getElementById("tagarDuplikatBox");
    if (parsed.duplicates.length > 0) {
        box.innerHTML = `
            <div class="error-list-box" style="max-width:none; margin-top:10px;">
                ${parsed.duplicates.map(d => `${escapeHtml(d.tagar)} <b>(${d.count}x)</b>`).join("<br>")}
            </div>`;
    } else {
        box.innerHTML = "";
    }
}
