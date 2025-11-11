// ===================== DOM REFERENCES =====================
const video = document.getElementById("camera");
const statusText = document.getElementById("status");
const historyList = document.getElementById("historyList");
const statusCard = document.querySelector(".status-card");
const statusIcon = document.querySelector(".status-icon");

const toggleCameraButton = document.getElementById("toggleCamera");
const toggleCameraText = document.getElementById("toggleCameraText");

// Status kartu perangkat otomatis (halaman deteksi)
const deviceStatusCard = document.getElementById("deviceStatusCard");
const deviceStatus = document.getElementById("deviceStatus");
const deviceTimer = document.getElementById("deviceTimer");
const timerValue = document.getElementById("timerValue");

// Status kartu perangkat pada halaman manual
const deviceStatusCardManual = document.getElementById("deviceStatusCardManual");
const deviceStatusManual = document.getElementById("deviceStatusManual");
const deviceTimerManual = document.getElementById("deviceTimerManual");
const timerValueManual = document.getElementById("timerValueManual");

const fileInput = document.getElementById("fileInput");
const manualStatus = document.getElementById("manualStatus");

// ===================== STATE =====================
let model = null;
let cameraStream = null;
let cameraActive = false;

let deviceTimerInterval = null;
let deviceTimerIntervalManual = null;
let remainingSeconds = 0;
let remainingSecondsManual = 0;

// Konfigurasi durasi perangkat berdasarkan tingkat kebusukan (detik)
const SPOILAGE_DURATION_CONFIG = {
    min: 60,   // minimal 1 menit
    max: 600,  // maksimal 10 menit
    scale: 540 // rentang tambahan (9 menit)
};

// ===================== CAMERA CONTROL =====================
async function startCamera() {
    // Cegah permintaan ulang jika kamera sudah aktif
    if (cameraActive) {
        return;
    }

    try {
        // Minta akses kamera; facingMode environment agar cocok untuk device mobile
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        video.srcObject = cameraStream;
        cameraActive = true;
        updateCameraToggleLabel();
        setStatus("Kamera aktif", "📷");
    } catch (error) {
        console.error("Gagal mengakses kamera:", error);
        setStatus("Kamera gagal diakses", "⚠️");
        updateCameraToggleLabel();
    }
}

function stopCamera() {
    if (!cameraStream) {
        return;
    }

    // Hentikan setiap track video agar lampu kamera mati
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
    video.srcObject = null;
    cameraActive = false;
    setStatus("Kamera dimatikan", "⏹️");
    updateCameraToggleLabel();
}

function updateCameraToggleLabel() {
    if (!toggleCameraText) {
        return;
    }

    toggleCameraText.textContent = cameraActive ? "Matikan Kamera" : "Nyalakan Kamera";
}

if (toggleCameraButton) {
    toggleCameraButton.addEventListener("click", async () => {
        if (cameraActive) {
            stopCamera();
        } else {
            await startCamera();
        }
    });
}

// ===================== UTILITIES =====================
function setStatus(text, emoji = null) {
    if (statusText) {
        statusText.innerText = text;
    }
    if (emoji && statusIcon) {
        statusIcon.textContent = emoji;
    }
}

function calculateDuration(spoilageLevel) {
    if (spoilageLevel <= 0) {
        return 0;
    }
    const normalized = Math.min(spoilageLevel / 100, 1);
    const duration = SPOILAGE_DURATION_CONFIG.min + (normalized * SPOILAGE_DURATION_CONFIG.scale);
    return Math.round(duration);
}

function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

// ===================== DEVICE CONTROL =====================
function turnOnDevice(durationSeconds, isManual = false) {
    const card = isManual ? deviceStatusCardManual : deviceStatusCard;
    const statusLabel = isManual ? deviceStatusManual : deviceStatus;
    const timerContainer = isManual ? deviceTimerManual : deviceTimer;
    const timerLabel = isManual ? timerValueManual : timerValue;
    const activeInterval = isManual ? deviceTimerIntervalManual : deviceTimerInterval;

    if (!card || !timerContainer || !timerLabel || !statusLabel) {
        return;
    }

    card.classList.add("active");
    statusLabel.textContent = "Menyala";
    timerContainer.style.display = "block";
    timerLabel.textContent = formatTime(durationSeconds);

    if (activeInterval) {
        clearInterval(activeInterval);
    }

    if (isManual) {
        remainingSecondsManual = durationSeconds;
    } else {
        remainingSeconds = durationSeconds;
    }

    const intervalId = setInterval(() => {
        if (isManual) {
            remainingSecondsManual -= 1;
            if (remainingSecondsManual <= 0) {
                turnOffDevice(true);
                return;
            }
            timerLabel.textContent = formatTime(remainingSecondsManual);
        } else {
            remainingSeconds -= 1;
            if (remainingSeconds <= 0) {
                turnOffDevice(false);
                return;
            }
            timerLabel.textContent = formatTime(remainingSeconds);
        }
    }, 1000);

    if (isManual) {
        deviceTimerIntervalManual = intervalId;
    } else {
        deviceTimerInterval = intervalId;
    }

    console.log(`KIPAS & UV ON (${isManual ? "Manual" : "Otomatis"}) selama ${formatTime(durationSeconds)}`);
}

function turnOffDevice(isManual = false) {
    const card = isManual ? deviceStatusCardManual : deviceStatusCard;
    const statusLabel = isManual ? deviceStatusManual : deviceStatus;
    const timerContainer = isManual ? deviceTimerManual : deviceTimer;
    const activeInterval = isManual ? deviceTimerIntervalManual : deviceTimerInterval;

    if (!card || !statusLabel || !timerContainer) {
        return;
    }

    if (activeInterval) {
        clearInterval(activeInterval);
    }

    if (isManual) {
        deviceTimerIntervalManual = null;
        remainingSecondsManual = 0;
    } else {
        deviceTimerInterval = null;
        remainingSeconds = 0;
    }

    card.classList.remove("active");
    statusLabel.textContent = "Mati";
    timerContainer.style.display = "none";

    console.log(`KIPAS & UV OFF (${isManual ? "Manual" : "Otomatis"})`);
}

// ===================== MODEL LOADING =====================
async function loadModel() {
    try {
        model = await tf.loadLayersModel("./model/model.json");
        setStatus("Model siap ✅", "✅");
        statusCard?.classList.remove("fresh", "spoiled");
    } catch (error) {
        console.error("Gagal memuat model:", error);
        setStatus("Model tidak ditemukan (Demo Mode)", "⚠️");
        // Pakai objek dummy supaya alur demo tetap berjalan
        model = { demo: true };
    }
}

// ===================== STATUS & RIWAYAT =====================
function updateStatusCard(result, spoilageLevel = 0) {
    if (!statusCard || !statusIcon || !statusText) {
        return;
    }

    statusCard.classList.remove("fresh", "spoiled");

    if (result === "Segar") {
        statusCard.classList.add("fresh");
        setStatus("Status: Segar", "✅");
    } else {
        statusCard.classList.add("spoiled");
        const levelText = spoilageLevel > 0 ? ` (Tingkat: ${spoilageLevel}%)` : "";
        setStatus(`Status: Busuk${levelText}`, "⚠️");
    }
}

function addToHistory(result, spoilageLevel = 0) {
    if (!historyList) {
        return;
    }

    const emptyItem = historyList.querySelector(".history-empty");
    if (emptyItem) {
        emptyItem.remove();
    }

    const time = new Date().toLocaleTimeString("id-ID");
    const emoji = result === "Segar" ? "✅" : "⚠️";
    const durationSeconds = result === "Busuk" ? calculateDuration(spoilageLevel) : 0;
    const durationLabel = durationSeconds > 0 ? `Durasi: ${formatTime(durationSeconds)}` : "";

    const entry = document.createElement("li");
    entry.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:20px;">${emoji}</span>
                <div>
                    <span style="font-weight:600;color:${result === 'Segar' ? '#16a085' : '#c0392b'};">${result}</span>
                    ${spoilageLevel > 0 ? `<span style="display:block;font-size:12px;color:#888;margin-top:2px;">Level: ${spoilageLevel}% ${durationLabel}</span>` : ""}
                </div>
            </div>
            <span style="font-size:13px;color:#999;">${time}</span>
        </div>
    `;

    historyList.insertBefore(entry, historyList.firstChild);

    while (historyList.children.length > 20) {
        historyList.removeChild(historyList.lastChild);
    }
}

// ===================== DETECTION SIMULATION =====================
function runFakeDetection() {
    if (!model || !cameraActive) {
        // Skip deteksi jika kamera nonaktif atau model belum siap
        return;
    }

    const isSpoiled = Math.random() > 0.6; // 40% kemungkinan busuk
    const result = isSpoiled ? "Busuk" : "Segar";
    const spoilageLevel = isSpoiled ? Math.floor(Math.random() * 81) + 20 : 0; // 20-100%

    if (isSpoiled) {
        const duration = calculateDuration(spoilageLevel);
        turnOnDevice(duration, false);
    } else if (deviceTimerInterval) {
        turnOffDevice(false);
    }

    updateStatusCard(result, spoilageLevel);
    addToHistory(result, spoilageLevel);
}

// Jalankan simulasi setiap 5 detik
setInterval(runFakeDetection, 5000);

// ===================== MANUAL CONTROLS =====================
document.getElementById("manualOn")?.addEventListener("click", () => {
    turnOnDevice(300, false);
});

document.getElementById("manualOff")?.addEventListener("click", () => {
    turnOffDevice(false);
});

document.getElementById("manualFanOn")?.addEventListener("click", () => {
    turnOnDevice(300, true);
});

document.getElementById("manualFanOff")?.addEventListener("click", () => {
    turnOffDevice(true);
});

// ===================== FILE INPUT HANDLER =====================
fileInput?.addEventListener("change", event => {
    const file = event.target.files?.[0];
    if (!manualStatus) {
        return;
    }

    if (file) {
        manualStatus.textContent = `File dipilih: ${file.name} (${(file.size / 1024).toFixed(2)} KB)`;
        manualStatus.style.color = "#16a085";
    } else {
        manualStatus.textContent = "Belum ada file yang dipilih.";
        manualStatus.style.color = "#666";
    }
});

// ===================== NAVIGATION =====================
function showPage(id) {
    document.querySelectorAll(".page").forEach(page => page.classList.remove("active"));
    document.getElementById(id)?.classList.add("active");

    document.querySelectorAll(".nav-btn").forEach(btn => {
        btn.classList.remove("active");
        if (btn.getAttribute("data-page") === id) {
            btn.classList.add("active");
        }
    });
}
window.showPage = showPage; // ekspor ke global agar bisa dipanggil dari HTML

// ===================== INITIALISATION =====================
(async function init() {
    await startCamera();
    await loadModel();
})();
