// ==================================
// FIREBASE CONFIGURATION
// ==================================

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAQtsoB-z4jlgOSli-znmE5C8I3YF9IWVo",
  authDomain: "knowladge-game.firebaseapp.com",
  projectId: "knowladge-game",
  storageBucket: "knowladge-game.firebasestorage.app",
  messagingSenderId: "304687615923",
  appId: "1:304687615923:web:3e9b6707ca7f82a13ac5c6",
  measurementId: "G-ZP2FKYV4SN"
};

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();



let activePlayer = {
    uid: null,
    name: null
};

let leaderboardListener = null;
let firebaseReady = false;

let nextQuizAction = null;


let sfxEnabled = true;        // khusus efek suara (dan suara soal)
let masterVolume = 0.8;

// --- SISTEM SKOR & PENYIMPANAN ---

let totalScore = 0;

let subjectScores = {
    matematika: 0,
    agama: 0,
    sejarah_indonesia: 0,
    pjok: 0,
    Bahasa_Indonesia: 0,
    b_madura: 0,
    b_inggris: 0,
    pendidikan_pancasila: 0
};


// Fungsi yang memutar file musik asli saat tombol "Mulai Main" ditekan
function startTheGame() {
    const bgmAudio = document.getElementById("bgm-audio");
    const bgmToggle = document.getElementById("bgm-toggle");

    if (bgmAudio && bgmToggle?.checked) {
    bgmAudio.volume = masterVolume;
    bgmAudio.play().catch(error => {
        console.warn("Audio tidak dapat diputar:", error);
    });
};
    showScreen(activePlayer.name ? "category-menu" : "player-screen");
}

// ==================================
// SFX (harus di luar fungsi apa pun)
// ==================================
const sfxList = ['correct', 'wrong', 'click', 'levelup', 'finish', 'pop'];
const sfx = {};
sfxList.forEach(name => {
    sfx[name] = new Audio(`sfx/${name}.mp3`);
    sfx[name].preload = 'auto';
});

function playSfx(name) {
    if (!sfxEnabled) return;
    const a = sfx[name];
    if (!a) return;
    const copy = a.cloneNode();   // supaya bisa tumpang tindih
    copy.volume = masterVolume;
    copy.play().catch(() => {});
}

// Panggilan lama tetap jalan
function playSound(type) {
    playSfx(type);
}

function canPlayBGM() {
   const t = document.getElementById('bgm-toggle');
    return !!(t && t.checked);
}

function updateVolume(val) {
    masterVolume = val / 100;
    const volValEl = document.getElementById('vol-val');
    if (volValEl) volValEl.innerText = val + '%';

    const bgmAudio = document.getElementById('bgm-audio');
    if (bgmAudio) bgmAudio.volume = masterVolume;
}

function saveSettings() {
    const sfxToggleEl = document.getElementById('sound-toggle');
    if (sfxToggleEl) sfxEnabled = sfxToggleEl.checked;

    // suara soal ikut mati bersama SFX, musik tidak
    if (!sfxEnabled) stopQuestionSound();
}

function toggleBGM() {
    const bgmAudio = document.getElementById('bgm-audio');
    if (!bgmAudio) return;

    if (canPlayBGM()) {
        if (!questionSoundActive) {
            bgmAudio.volume = masterVolume;
            bgmAudio.play().catch(e => console.log("Gagal memutar audio:", e));
        }
    } else {
        bgmAudio.pause();
    }
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.classList.add('active');
    }
}

// ==================================
// SISTEM PEMAIN ONLINE
// ==================================

async function initializeOnlineGame() {
    const status = document.getElementById("player-status");

    try {
        firebaseReady = false;

        if (!auth.currentUser) {
            await auth.signInAnonymously();
        }

        activePlayer.uid = auth.currentUser.uid;

        const playerRef = db
            .collection("players")
            .doc(activePlayer.uid);

        const playerDoc = await playerRef.get();

        if (playerDoc.exists) {
            const data = playerDoc.data();

            activePlayer.name = data.name || null;

            totalScore = Number(data.score) || 0;

            subjectScores = {
                ...subjectScores,
                ...(data.subjectScores || {})
            };

            unlockedLevels = data.unlockedLevels || {};

            localStorage.setItem(
                "unlockedLevels",
                JSON.stringify(unlockedLevels)
            );

        } else {
            activePlayer.name = null;
        }

        firebaseReady = true;

        // Pemain lama langsung masuk halaman utama
        if (activePlayer.name) {
            showScreen("main-menu");
        } else {
            showScreen("player-screen");
        }

        if (status) {
            status.textContent = activePlayer.name
                ? "Selamat datang kembali, " + activePlayer.name
                : "Silakan masukkan nama pemain.";
        }

    } catch (error) {
        console.error("Firebase Error:", error);

        firebaseReady = false;

        showScreen("player-screen");

        if (status) {
            status.textContent =
                "Koneksi gagal: " + error.message;
        }
    }
}

// ==================================
// DAFTAR PEMAIN
// ==================================

async function registerPlayer() {

    const nameInput = document.getElementById("player-name");
    const status = document.getElementById("player-status");
    const btn = document.getElementById("player-start-btn");

    if (!nameInput || !status || !btn) return;

    const name = nameInput.value.trim();

    if (name.length < 3 || name.length > 25) {
        alert("Nama harus terdiri dari 3 sampai 25 karakter!");
        return;
    }

    if (!firebaseReady || !activePlayer.uid) {
        status.textContent = "Menghubungkan ke server, tunggu sebentar...";
        return;
    }

    try {

        btn.disabled = true;
        status.textContent = "Mendaftarkan pemain...";

        const playerRef = db
            .collection("players")
            .doc(activePlayer.uid);

        const playerDoc = await playerRef.get();

        if (playerDoc.exists) {

            const data = playerDoc.data();

            activePlayer.name = data.name;

            totalScore = data.score || 0;

            subjectScores = {
                ...subjectScores,
                ...(data.subjectScores || {})
            };

            unlockedLevels = data.unlockedLevels || {};

        } else {

            activePlayer.name = name;

            await playerRef.set({
                name: name,
                score: 0,
                subjectScores: subjectScores,
                unlockedLevels: {},
                createdAt:
                    firebase.firestore.FieldValue.serverTimestamp(),
                updatedAt:
                    firebase.firestore.FieldValue.serverTimestamp()
            });

        }

        localStorage.setItem(
            "unlockedLevels",
            JSON.stringify(unlockedLevels)
        );

        status.textContent = "";

        showScreen("main-menu");

    } catch (error) {

        console.error("Pendaftaran gagal:", error);

        status.textContent =
            "Gagal mendaftar: " + error.message;

    } finally {

        btn.disabled = false;

    }
}




// ==================================
// MENYIMPAN SKOR ONLINE
// ==================================

async function updatePlayerScore() {

    if (!firebaseReady || !activePlayer.uid || !activePlayer.name) {
        return false;
    }

    try {

        const playerRef = db
            .collection("players")
            .doc(activePlayer.uid);

        await playerRef.set({
            name: activePlayer.name,
            score: Number(totalScore) || 0,
            subjectScores: subjectScores,
            unlockedLevels: unlockedLevels,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        return true;

    } catch (error) {

        console.error("Gagal menyimpan skor:", error);

        return false;
    }
}

// --- FITUR LEADERBOARD & PEMBERITAHUAN RESET SKOR ---

// ==================================
// LEADERBOARD ONLINE
// ==================================

function showLeaderboard() {

    const content =
        document.getElementById("leaderboard-content");

    content.innerHTML =
        "<p>Memuat peringkat pemain...</p>";

    document.getElementById(
        "leaderboard-popup"
    ).classList.add("show");

    // Hentikan listener lama
    if (leaderboardListener) {
        leaderboardListener();
        leaderboardListener = null;
    }

    leaderboardListener = db
        .collection("players")
        .orderBy("score", "desc")
        .limit(100)
        .onSnapshot(snapshot => {

            content.innerHTML = "";

            let ranking = [];

            snapshot.forEach(doc => {

                ranking.push({
                    id: doc.id,
                    ...doc.data()
                });

            });

            if (ranking.length === 0) {

                content.innerHTML =
                    "<p>Belum ada pemain.</p>";

                return;
            }

            ranking.forEach((player, index) => {

                const item =
                    document.createElement("div");

                item.className = "leaderboard-item";

                const rank =
                    document.createElement("span");

                rank.className = "leaderboard-rank";

                rank.textContent =
                    index === 0 ? "🥇" :
                    index === 1 ? "🥈" :
                    index === 2 ? "🥉" :
                    "#" + (index + 1);

                const name =
                    document.createElement("span");

                name.textContent =
                    player.name || "Pemain";

                if (player.id === activePlayer.uid) {
                    name.textContent += " (Kamu)";
                    name.style.fontWeight = "bold";
                }

                const score =
                    document.createElement("span");

                score.textContent =
                    (player.score || 0) + " Poin";

                item.appendChild(rank);
                item.appendChild(name);
                item.appendChild(score);

                content.appendChild(item);

            });

         const rankEl = document.getElementById("leaderboard-rangking-pemain");
if (rankEl) rankEl.textContent = ranking.length + " pemain";

const totalEl = document.getElementById("leaderboard-total-score");
if (totalEl) totalEl.textContent = totalScore;

        }, error => {

            console.error("Leaderboard error:", error);

            content.innerHTML =
                "<p>Gagal memuat leaderboard.</p>";

        });
}


function closeLeaderboard() {
    const popup = document.getElementById("leaderboard-popup");

    if (popup) {
        popup.classList.remove("show");
    }

    if (leaderboardListener) {
        leaderboardListener();
        leaderboardListener = null;
    }
}

async function executeResetLevel() {
    closeResetLevel();

    // Reset level dan posisi soal
    unlockedLevels = {};
    quizProgress = {};
    saveQuizProgress();
    saveProgress();

    // Reset poin
    totalScore = 0;
    for (let key in subjectScores) {
        subjectScores[key] = 0;
    }

    await updatePlayerScore();

    const popup = document.getElementById("reset-level-success");
    if (popup) {
        popup.classList.add("show");
    }

    if (currentCategory) {
        "main-menu"
    }
}

// --- STRUKTUR DATA KUIS (10 SOAL PER SUB-KATEGORI) ---
const quizData = {
    matematika: {
        name: "Matematika",
        subCategories: {
            "pertambahan": [
                { q: "Berapakah hasil dari 5 + 5?", options: ["10", "5", "15"], a: 0 , materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 5 + 5 = 10. Jadi jawaban yang benar adalah 10."},
                { q: "Berapakah hasil dari 7 + 9?", options: ["15", "18", "16"], a: 2 , materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 5 + 5 = 10. Jadi jawaban yang benar adalah 10."},
                { q: "Berapakah hasil dari 4 + 7?", options: ["10", "12", "11"], a: 2 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 4 + 7 = 11. Jadi jawaban yang benar adalah 11."},
                { q: "Berapakah hasil dari 23 + 14?", options: ["35", "37", "39"], a: 1 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 23 + 14 = 37. Jadi jawaban yang benar adalah 37."},
                { q: "Berapakah hasil dari 15 + 28?", options: ["44", "41", "43"], a: 2 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 15 + 28 = 43. Jadi jawaban yang benar adalah 43."},
                { q: "Berapakah hasil dari 47 + 36?", options: ["81", "83", "82"], a: 1 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 47 + 36 = 83. Jadi jawaban yang benar adalah 83."},
                { q: "Berapakah hasil dari 342 + 125?",img: "asset/pertambahan3.1.png", options: ["467", "447", "477"], a: 0 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 342 + 125 = 467. Jadi jawaban yang benar adalah 467."},
                { q: "Berapakah hasil dari 486 + 275?",img: "asset/pertambahan3.2.png", options: ["741", "771", "761"], a: 2 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 486 + 275 = 761. Jadi jawaban yang benar adalah 761."},
                { q: "Berapakah hasil dari 539 + 384?",img: "asset/pertambahan3.3.png", options: ["913", "923", "903"], a: 1 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 539 + 384 = 923. Jadi jawaban yang benar adalah 923."},
                { q: "Berapakah hasil dari 2.450 + 1.320?", options: ["3.870", "3.570", "3.770"], a: 2 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 2.450 + 1.320 = 3.770. Jadi jawaban yang benar adalah 3.770."},
                { q: "Berapakah hasil dari 3.425 + 1.897?", options: ["5.212", "5.312", "5.322"], a: 2 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 3.425 + 1.897 = 5.322. Jadi jawaban yang benar adalah 5.322."},
                { q: "Berapakah hasil dari 2,5 + 1,75?", options: ["4,15", "4,25", "3,25"], a: 1 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 2,5 + 1,75 = 4,25. Jadi jawaban yang benar adalah 4,25."},
                { q: "Berapakah hasil dari 45.672 + 38.948?", options: ["84.520", "85.610", "84.620"], a: 2 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 45.672 + 38.948 = 84.620. Jadi jawaban yang benar adalah 84.620."},
                { q: "Berapakah hasil dari 7.500 + 28.325?", options: ["35.825", "33.825", "36.825"], a: 0 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 7.500 + 28.325 = 35.825. Jadi jawaban yang benar adalah 35.825."},
                { q: "Berapakah hasil dari 323.820 + 210.350?", options: ["534.170", "524.170", "514.170"], a: 0 ,materi: "Penjumlahan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 323.820 + 210.350 = 534.170. Jadi jawaban yang benar adalah 534.170."},
            ],
            "pengurangan": [
                { q: "Berapakah hasil dari 9 - 4?", options: ["6", "5", "7"], a: 1 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 9 - 4 = 5. Jadi jawaban yang benar adalah 5."},
                { q: "Berapakah hasil dari 25 - 12?", options: ["11", "13", "14"], a: 1 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 25 - 12 = 13. Jadi jawaban yang benar adalah 13."},
                { q: "Berapakah hasil dari 50 - 20?", options: ["30", "25", "35"], a: 0 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 50 - 20 = 30. Jadi jawaban yang benar adalah 30."},
                { q: "Berapakah hasil dari 48 - 25?", options: ["21", "25", "23"], a: 2 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 48 - 25 = 23. Jadi jawaban yang benar adalah 23."},
                { q: "Berapakah hasil dari 52 - 27?", options: ["25", "24", "35"], a: 0 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 52 - 27 = 25. Jadi jawaban yang benar adalah 25."},
                { q: "Berapakah hasil dari 70 - 36?", options: ["44", "34", "36"], a: 1 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 70 - 36 = 34. Jadi jawaban yang benar adalah 34."},
                { q: "Berapakah hasil dari 542 - 278?",img: "asset/pengurangan3.1.png", options: ["254", "274", "264"], a: 2 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 542 - 278 = 264. Jadi jawaban yang benar adalah 264."},
                { q: "Berapakah hasil dari 703 - 456?",img: "asset/pengurangan3.2.png", options: ["347", "247", "357"], a: 1 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 703 - 456 = 247. Jadi jawaban yang benar adalah 247."},
                { q: "Berapakah hasil dari 821 - 475?",img: "asset/pengurangan3.3.png", options: ["346", "356", "456"], a: 0 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 821 - 475 = 346. Jadi jawaban yang benar adalah 346."},
                { q: "Berapakah hasil dari 5.312 - 2.845?", options: ["2.637", "2.467", "2.457"], a: 1 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 5.312 - 2.845 = 2.467. Jadi jawaban yang benar adalah 2.467."},
                { q: "Berapakah hasil dari 6.000 - 3.429?", options: ["2.471", "2.671", "2.571"], a: 2 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 6.000 - 3.429  = 2.571. Jadi jawaban yang benar adalah 2.571."},
                { q: "Berapakah hasil dari 45,8 - 12,35?", options: ["33,55", "34,45", "33,45"], a: 2 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 45,8 - 12,35 = 33,45. Jadi jawaban yang benar adalah 33,45."},
                { q: "Berapakah hasil dari 65.420 - 38.915?", options: ["26.505", "25.505", "26.405"], a: 0 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 65.420 - 38.915 = 26.505. Jadi jawaban yang benar adalah 26.505."},
                { q: "Berapakah hasil dari 250.000 - 148.650?", options: ["102.450", "100.350", "101.350"], a: 2 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 250.000 - 148.650 = 101.350. Jadi jawaban yang benar adalah 101.350."},
                { q: "Berapakah hasil dari 125.500 - 83.950?", options: ["41.550", "41.450", "40.550"], a: 0 ,materi: "Pengurangan adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 125.500 - 83.950 = 41.550. Jadi jawaban yang benar adalah 41.550."},
            ],
            "perkalian": [
                { q: "Berapakah hasil dari 3 x 4?", options: ["12", "14", "10"], a: 0 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 3 x 4 = 12. Jadi jawaban yang benar adalah 12."},
                { q: "Berapakah hasil dari 5 x 6?", options: ["25", "30", "35"], a: 1 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 5 x 6 = 30. Jadi jawaban yang benar adalah 30."},
                { q: "Berapakah hasil dari 7 x 8?", options: ["54", "56", "64"], a: 1 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 7 x 8 = 56. Jadi jawaban yang benar adalah 56."},
                { q: "Berapakah hasil dari 24 x 3?", options: ["62", "72", "76"], a: 1 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 24 x 3 = 72. Jadi jawaban yang benar adalah 72."},
                { q: "Berapakah hasil dari 4 x 35?", options: ["140", "145", "125"], a: 0 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 4 x 35 = 140. Jadi jawaban yang benar adalah 140."},
                { q: "Berapakah hasil dari 48 x 5?", options: ["230", "220", "240"], a: 2 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 48 x 5 = 240. Jadi jawaban yang benar adalah 240."},
                { q: "Berapakah hasil dari 14 x 23?", options: ["332", "322", "302"], a: 1 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 14 x 23 = 322. Jadi jawaban yang benar adalah 322."},
                { q: "Berapakah hasil dari 345 x 2?", options: ["680", "670", "690"], a: 2 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 345 x 2 = 690. Jadi jawaban yang benar adalah 690."},
                { q: "Berapakah hasil dari 18 x 25?", options: ["450", "430", "460"], a: 0 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 18 x 25 = 450. Jadi jawaban yang benar adalah 450."},
                { q: "Berapakah hasil dari 215 x 12?", options: ["2.680", "2.560", "2.580"], a: 2 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 215 x 12 = 2.580. Jadi jawaban yang benar adalah 2.580."},
                { q: "Berapakah hasil dari 3,4 x 1,5?", options: ["5,1", "5,4", "4,9"], a: 0 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 3,4 x 1,5 = 5,1. Jadi jawaban yang benar adalah 5,1."},
                { q: "Berapakah hasil dari 24 x 420?", options: ["9.980", "10.080", "10.180"], a: 1 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 24 x 420 = 10.080. Jadi jawaban yang benar adalah 10.080."},
                { q: "Berapakah hasil dari 1.245 x 36?", options: ["43.820", "44.820", "44.720"], a: 1 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 1.245 x 36 = 44.820. Jadi jawaban yang benar adalah 44.820."},
                { q: "Berapakah hasil dari 30 x 83?", options: ["2.490", "2.480", "2.390"], a: 0 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 30 x 83 = 2.490. Jadi jawaban yang benar adalah 2.490."},
                { q: "Berapakah hasil dari 800 x 18?", options: ["14.444", "14.400", "14.600"], a: 1 ,materi: "Perkalian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 800 x 18 = 14.400. Jadi jawaban yang benar adalah 14.400."},
            ],
            "pembagian": [
                { q: "Berapakah hasil dari 12 : 3?", options: ["4", "3", "5"], a: 0 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 12 : 3 = 4. Jadi jawaban yang benar adalah 4."},
                { q: "Berapakah hasil dari 20 : 5?", options: ["5", "4", "6"], a: 1 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 20 : 5 = 4. Jadi jawaban yang benar adalah 4."},
                { q: "Berapakah hasil dari 36 : 6?", options: ["6", "7", "8"], a: 0 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 36 : 6 = 6. Jadi jawaban yang benar adalah 6."},
                { q: "Berapakah hasil dari 49 : 7?", options: ["6", "7", "8"], a: 1 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 49 : 7 = 7. Jadi jawaban yang benar adalah 7."},
                { q: "Berapakah hasil dari 81 : 9?", options: ["9", "8", "10"], a: 0 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 81 : 9 = 9. Jadi jawaban yang benar adalah 9."},
                { q: "Berapakah hasil dari 100 : 10?", options: ["10", "100", "1"], a: 0 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 100 : 10 = 10. Jadi jawaban yang benar adalah 10."},
                { q: "Berapakah hasil dari 64 : 8?",img: "asset/pembagian3.1.png", options: ["7", "8", "9"], a: 1 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 64 : 8 = 8. Jadi jawaban yang benar adalah 8."},
                { q: "Berapakah hasil dari 50 : 2?",img: "asset/pembagian3.2.png", options: ["20", "25", "30"], a: 1 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 50 : 2 = 25. Jadi jawaban yang benar adalah 25."},
                { q: "Berapakah hasil dari 144 : 12?",img: "asset/pembagian3.3.png", options: ["12", "11", "14"], a: 0 ,materi: "Pembagian adalah operasi matematika untuk menggabungkan dua bilangan. Pada soal ini, 144 : 12 = 12. Jadi jawaban yang benar adalah 12."},
                { q: "Berapakah hasil dari 150 : 3?", options: ["40", "50", "60"], a: 1 ,materi: "Pembagian adalah operasi matematika untuk membagi suatu bilangan menjadi bagian yang sama rata. Pada soal ini, 150 : 3 = 50. Jadi jawaban yang benar adalah 50."},
                { q: "Berapakah hasil dari 45 : 5?", options: ["8", "9", "7"], a: 1, materi: "Pembagian adalah operasi matematika untuk membagi suatu bilangan menjadi bagian yang sama rata. Pada soal ini, 45 : 5 = 9. Jadi jawaban yang benar adalah 9." },
                {  q: "Berapakah hasil dari 72 : 8?", options: ["9", "8", "6"], a: 0, materi: "Pembagian adalah operasi matematika untuk membagi suatu bilangan menjadi bagian yang sama rata. Pada soal ini, 72 : 8 = 9. Jadi jawaban yang benar adalah 9." },
                { q: "Berapakah hasil dari 54 : 6?", options: ["7", "8", "9"], a: 2, materi: "Pembagian adalah operasi matematika untuk membagi suatu bilangan menjadi bagian yang sama rata. Pada soal ini, 54 : 6 = 9. Jadi jawaban yang benar adalah 9."  },
                { q: "Berapakah hasil dari 96 : 8?", options: ["11", "12", "13"], a: 1, materi: "Pembagian adalah operasi matematika untuk membagi suatu bilangan menjadi bagian yang sama rata. Pada soal ini, 96 : 8 = 12. Jadi jawaban yang benar adalah 12." },
                { q: "Berapakah hasil dari 120 : 15?", options: ["6", "7", "8"], a: 2, materi: "Pembagian adalah operasi matematika untuk membagi suatu bilangan menjadi bagian yang sama rata. Pada soal ini, 120 : 15 = 8. Jadi jawaban yang benar adalah 8." }

            ],
            "rumus": [
                { q: "Apakah rumus volume balok?", options: ["s x s x s", "p x l x t", "1/2 x a x t"], a: 1 ,materi: "Volume balok diperoleh dengan mengalikan ketiga ukuran rusuk utamanya, yaitu panjang, lebar, dan tinggi bangun ruang tersebut. Jawabannya adalah p x l x t."},
                { q: "Berapakah luas persegi panjang dengan panjang=6 dan lebar=12?", options: ["68", "72", "80"], a: 1 ,materi: "Luas persegi panjang dihitung menggunakan rumus panjang dikali lebar, sehingga 6 dikali 12 menghasilkan 72. Jawabannya adalah 72."},
                { q: "Apakah rumus luas persegi?", options: ["s x s", "p x l", "s + s + s"], a: 0 ,materi: "Karena keempat sisi pada persegi memiliki panjang yang sama, luasnya ditentukan dengan mengalikan panjang sisi dengan sisinya sendiri. Jawabannya adalah s x s."},
                { q: "Apakah rumus keliling lingkaran?", options: ["2 x pi x r", "pi x r x r", "s x 4"], a: 0 , materi: "Keliling lingkaran adalah panjang garis lengkung yang mengelilingi lingkaran, yang dihitung dari perkalian 2, konstanta pi, dan jari-jari (r). Jawabannya adalah 2 x pi x r."},
                { q: "Apakah rumus luas persegi panjang?", options: ["2 x (p + l)", "p x l", "s x s"], a: 1, materi: "Luas persegi panjang diperoleh dengan mengalikan ukuran sisi panjang (p) dengan sisi lebarnya (l). Jawabannya adalah p x l." },
                { q: "Apakah rumus luas segitiga?", options: ["1/2 x a x t", "p x l", "s x s x s"], a: 0 ,materi: "Luas segitiga merupakan setengah dari luas persegi panjang yang membingkainya, yakni setengah dikali panjang alas (a) dan tinggi (t). Jawabannya adalah 1/2 x a x t."},
                { q: "Berapakah keliling persegi dengan sisi 5 cm?",img: "asset/rumus3.1.png", options: ["15 cm", "20 cm", "25 cm"], a: 1 ,materi: "Keliling persegi dihitung dengan menjumlahkan keempat sisinya atau menggunakan rumus 4 x sisi (4 x 5 cm = 20 cm). Jawabannya adalah 20 cm."},
                { q: "Apakah rumus volume kubus?",img: "asset/rumus3.2.png", options: ["p x l x t", "s x s x s", "6 x s"], a: 1 , materi: "Kubus memiliki panjang, lebar, dan tinggi yang seluruhnya sama panjang (s), sehingga volumenya adalah sisi pangkat tiga. Jawabannya adalah s x s x s."},
                { q: "Apakah rumus luas jajar genjang?",img: "asset/rumus3.3.png", options: ["a x t", "1/2 x a x t", "d1 x d2"], a: 0, materi: "Luas jajar genjang dihitung dengan mengalikan panjang sisi alas (a) dengan tinggi tegak lurusnya (t). Jawabannya adalah a x t." },
                { q: "Berapakah luas lingkaran dengan jari-jari 7 cm?", options: ["154 cm2", "144 cm2", "134 cm2"], a: 0 ,materi: "Gunakan rumus luas lingkaran pi x r x r dengan pi = 22/7, sehingga perhitungannya menjadi 22/7 x 7 x 7 = 22 x 7 = 154 cm2. Jawabannya adalah 154 cm2."},
                { q: "Apakah rumus luas lingkaran?", options: ["pi x r x r", "2 x pi x r", "2 x (p + l)"], a: 0, materi: "Luas daerah di dalam lingkaran dihitung dengan mengalikan nilai pi (22/7 atau 3,14) dengan kuadrat panjang jari-jarinya. Jawabannya adalah pi x r x r."},
                { q: "Berapakah keliling persegi panjang dengan panjang 10 cm dan lebar 4 cm?", options: ["28 cm", "40 cm", "14 cm"], a: 0, materi: "Keliling persegi panjang dirumuskan sebagai 2 x (p + l), yaitu 2 x (10 + 4) = 2 x 14 = 28 cm. Jawabannya adalah 28 cm."},
                { q: "Berapakah luas segitiga yang memiliki alas 8 cm dan tinggi 5 cm?", options: ["20 cm2", "40 cm2", "13 cm2"], a: 0, materi: "Masukkan nilai ke dalam rumus 1/2 x alas x tinggi, yaitu 1/2 x 8 x 5 = 4 x 5 = 20 cm2. Jawabannya adalah 20 cm2."},
                { q: "Berapakah volume kubus jika panjang rusuknya 4 cm?", options: ["64 cm3", "16 cm3", "24 cm3"], a: 0, materi: "Volume kubus dihitung dengan mengalikan rusuk sebanyak tiga kali (s x s x s), yaitu 4 x 4 x 4 = 64 cm3. Jawabannya adalah 64 cm3."},
                { q: "Apakah rumus mencari kecepatan rata-rata?", options: ["Jarak / Waktu", "Jarak x Waktu", "Waktu / Jarak"], a: 0, materi: "Kecepatan menyatakan seberapa jauh jarak yang ditempuh dalam setiap satuan waktu, sehingga diperoleh dengan membagi jarak tempuh dengan waktu. Jawabannya adalah Jarak / Waktu."}
            ]
        }
    },
    agama: {
        name: "Pendidikan Agama Islam",
        subCategories: {
            "Fiqih & Ibadah": [
                { q: "Rukun Islam yang pertama adalah...", options: ["Shalat", "Syahadat", "Zakat"], a: 1 ,materi: "Rukun Islam terdiri atas lima pilar utama, dan fondasi pertamanya adalah mengucapkan dua kalimat persaksian keesaan Allah serta kerasulan Nabi Muhammad SAW. Jawabannya adalah Syahadat."},
                { q: "Shalat fardhu dalam sehari semalam dikerjakan sebanyak...", options: ["4 waktu", "5 waktu", "6 waktu"], a: 1 ,materi: "Umat Islam diwajibkan mendirikan shalat wajib pada lima waktu yang telah ditentukan, yakni Subuh, Zuhur, Asar, Magrib, dan Isya. Jawabannya adalah 5 waktu."},
                { q: "Kitab suci umat Islam adalah...", options: ["Injil", "Taurat", "Al-Qur'an"], a: 2 ,materi: "Al-Qur'an adalah kalam Allah SWT yang diturunkan kepada Nabi Muhammad SAW melalui Malaikat Jibril sebagai pedoman hidup seluruh umat manusia. Jawabannya adalah Al-Qur'an."},
                { q: "Malaikat yang bertugas menyampaikan wahyu adalah...", options: ["Mikail", "Jibril", "Izrail"], a: 1 ,materi: "Di antara sepuluh malaikat yang wajib diimani, Malaikat Jibril mendapat amanah khusus untuk menyampaikan wahyu Allah kepada para nabi dan rasul. Jawabannya adalah Jibril."},
                { q: "Puasa wajib umat Islam dikerjakan pada bulan...", options: ["Syawal", "Ramadhan", "Rajab"], a: 1 ,materi: "Ibadah puasa fardhu dilaksanakan selama satu bulan penuh pada bulan kesembilan dalam kalender Hijriah dengan menahan diri dari makan, minum, dan pembatal puasa sejak fajar hingga magrib. Jawabannya adalah Ramadhan."},
                { q: "Nabi dan Rasul terakhir bagi umat Islam adalah...", options: ["Nabi Musa AS", "Nabi Isa AS", "Nabi Muhammad SAW"], a: 2 ,materi: "Nabi Muhammad SAW bergelar Khatamul Anbiya yang berarti penutup seluruh rangkaian nabi dan rasul sehingga tidak ada lagi nabi setelah beliau. Jawabannya adalah Nabi Muhammad SAW."},
                { q: "Jumlah rakaat pada shalat Subuh adalah...", options: ["2 rakaat", "3 rakaat", "4 rakaat"], a: 0 ,materi: "Shalat fardhu yang dikerjakan sejak terbit fajar hingga menjelang matahari terbit ini memiliki jumlah rakaat paling sedikit di antara shalat wajib lainnya. Jawabannya adalah 2 rakaat."},
                { q: "Arah kiblat umat Islam saat shalat menghadap ke...", options: ["Gereja", "Ka'bah/Mekkah", "Timur"], a: 1 ,materi: "Seluruh umat Islam di berbagai penjuru dunia menghadapkan wajah dan tubuh ke arah bangunan suci Baitullah di Masjidil Haram ketika mendirikan shalat. Jawabannya adalah Ka'bah/Mekkah."},
                { q: "Malaikat yang bertugas mencabut nyawa adalah...", options: ["Israfil", "Izrail", "Munkar"], a: 1 ,materi: "Setiap makhluk yang bernyawa pasti akan mengalami kematian, dan tugas mencabut ruh ketika ajal tiba diamanahkan kepada Malaikat Izrail. Jawabannya adalah Izrail."},
                { q: "Membayar zakat fitrah dikeluarkan pada bulan...", options: ["Ramadhan", "Dzulhijjah", "Muharram"], a: 0 ,materi: "Zakat fitrah berupa makanan pokok wajib ditunaikan oleh setiap muslim yang mampu sejak awal Ramadhan hingga sebelum pelaksanaan shalat Idul Fitri. Jawabannya adalah Ramadhan."},
                { q: "Bersuci dari hadas kecil sebelum melaksanakan shalat dilakukan dengan cara...", options: ["Wudhu", "Tayamum saja", "Mandi besar"], a: 0 ,materi: "Wudhu menggunakan air suci yang menyucikan merupakan syarat sah shalat untuk menghilangkan hadas kecil pada anggota tubuh tertentu. Jawabannya adalah Wudhu."},
                { q: "Jumlah rakaat pada shalat Magrib adalah...", options: ["3 rakaat", "2 rakaat", "4 rakaat"], a: 0 ,materi: "Shalat Magrib merupakan satu-satunya shalat fardhu lima waktu yang memiliki jumlah rakaat ganjil, yakni dikerjakan setelah matahari terbenam. Jawabannya adalah 3 rakaat."},
                { q: "Ibadah haji diwajibkan bagi umat Islam yang...", options: ["Mampu secara fisik dan biaya", "Berusia di bawah 10 tahun", "Tinggal di kota besar saja"], a: 0 ,materi: "Rukun Islam kelima ini memiliki syarat istitha'ah, artinya kewajiban tersebut berlaku bagi muslim yang sehat jasmani, aman perjalanan, dan memiliki bekal cukup. Jawabannya adalah Mampu secara fisik dan biaya."},
                { q: "Rukun Iman dalam ajaran Islam berjumlah...", options: ["6 perkara", "5 perkara", "4 perkara"], a: 0 ,materi: "Rukun Iman mencakup keyakinan kepada Allah, malaikat, kitab-kitab, rasul-rasul, hari akhir, serta qada dan qadar. Jawabannya adalah 6 perkara."},
                { q: "Perbuatan membasuh seluruh tubuh dengan air suci untuk menghilangkan hadas besar disebut...", options: ["Mandi wajib / janabah", "Istinja", "Wudhu"], a: 0 ,materi: "Apabila seseorang mengalami hadas besar, ia diwajibkan meratakan air ke seluruh tubuh disertai niat bersuci sebelum melaksanakan ibadah shalat. Jawabannya adalah Mandi wajib / janabah."}
            ],
            "Sejarah": [
                { q: "Nabi yang dijuluki sebagai bapak para nabi adalah...", options: ["Nabi Ibrahim AS", "Nabi Nuh AS", "Nabi Adam AS"], a: 0 ,materi: "Nabi Ibrahim AS mendapat gelar Abul Anbiya karena dari garis keturunan beliaulah lahir banyak nabi dan rasul besar, seperti Nabi Ismail, Nabi Ishaq, Nabi Yaqub, hingga Nabi Muhammad SAW. Jawabannya adalah Nabi Ibrahim AS."},
                { q: "Kota tempat kelahiran Nabi Muhammad SAW adalah...", options: ["Madinah", "Mekkah", "Jerusalem"], a: 1 ,materi: "Nabi Muhammad SAW dilahirkan pada hari Senin, 12 Rabiul Awal Tahun Gajah di kota suci tempat berdirinya Ka'bah [20.1.12]. Jawabannya adalah Mekkah."},
                { q: "Gelar yang diberikan kepada Nabi Muhammad SAW sebelum diangkat menjadi nabi adalah...", options: ["Al-Amin", "Al-Faruq", "As-Siddiq"], a: 0 ,materi: "Sejak muda sebelum menerima wahyu kenabian, masyarakat Quraisy menjuluki Nabi Muhammad SAW dengan gelar Al-Amin karena kejujuran dan sifat dapat dipercaya beliau. Jawabannya adalah Al-Amin."},
                { q: "Sahabat Nabi yang mendapat gelar Ash-Shiddiq adalah...", options: ["Umar bin Khattab", "Abu Bakar", "Ali bin Abi Thalib"], a: 1 ,materi: "Sahabat terdekat Rasulullah SAW ini diberi gelar Ash-Shiddiq karena selalu membenarkan perkataan Nabi tanpa ragu, termasuk saat peristiwa Isra Mikraj [20.1.2]. Jawabannya adalah Abu Bakar."},
                { q: "Perang pertama dalam sejarah Islam adalah perang...", options: ["Badar", "Uhud", "Khandak"], a: 0 ,materi: "Perang Badar terjadi pada tanggal 17 Ramadan tahun 2 Hijriah antara 313 pasukan Muslim melawan sekitar 1.000 pasukan Quraisy dan berakhir dengan kemenangan umat Islam. Jawabannya adalah Badar."},
                { q: "Tempat hijrah Nabi Muhammad SAW dari Mekkah adalah ke kota...", options: ["Thif", "Madinah", "Syam"], a: 1 ,materi: "Nabi Muhammad SAW berhijrah ke Yatsrib (yang kemudian berganti nama menjadi Madinah) atas perintah Allah SWT untuk menyelamatkan dakwah Islam dan membangun peradaban baru. Jawabannya adalah Madinah."},
                { q: "Istri pertama Nabi Muhammad SAW bernama...", options: ["Aisyah", "Khadijah", "Fatimah"], a: 1 ,materi: "Siti Khadijah binti Khuwailid adalah istri pertama Rasulullah SAW sekaligus orang pertama yang beriman kepada kenabian beliau dan selalu mendukung dakwah dengan jiwa serta hartanya. Jawabannya adalah Khadijah."},
                { q: "Paman Nabi Muhammad SAW yang merawat beliau sejak kecil bernama...", options: ["Abu Lahab", "Abu Thalib", "Hamzah"], a: 1 ,materi: "Setelah kakeknya Abdul Muthalib wafat saat Nabi berusia 8 tahun, Abu Thalib mengasuh dan membela Nabi Muhammad SAW hingga akhir hayatnya. Jawabannya adalah Abu Thalib."},
                { q: "Masjid pertama yang dibangun oleh Nabi Muhammad SAW di Madinah adalah...", options: ["Masjidil Haram", "Masjid Nabawi", "Masjid Quba"], a: 2 ,materi: "Masjid Quba didirikan oleh Rasulullah SAW di pinggiran kota Madinah saat beliau baru tiba dari perjalanan hijrah pada tahun 1 Hijriah. Jawabannya adalah Masjid Quba."},
                { q: "Khulafaur Rasyidin yang pertama adalah...", options: ["Abu Bakar Ash-Shiddiq", "Umar bin Khattab", "Usman bin Affan"], a: 0 ,materi: "Setelah Rasulullah SAW wafat pada tahun 632 Masehi, kaum Muslimin membaiat Abu Bakar Ash-Shiddiq sebagai khalifah pertama penerus kepemimpinan umat Islam. Jawabannya adalah Abu Bakar Ash-Shiddiq."},
                { q: "Gua tempat Nabi Muhammad SAW menerima wahyu pertama kali adalah...", options: ["Gua Tsur", "Gua Hira", "Gua Uhud"], a: 1 ,materi: "Wahyu pertama yakni Surah Al-Alaq ayat 1-5 diturunkan melalui Malaikat Jibril saat Nabi Muhammad SAW berkhalwat di Gua Hira. Jawabannya adalah Gua Hira."},
                { q: "Peristiwa penaklukan kembali Kota Mekkah oleh kaum Muslimin tanpa pertumpahan darah disebut...", options: ["Fathu Makkah", "Perjanjian Hudaibiyah", "Haji Wada"], a: 0 ,materi: "Fathu Makkah terjadi pada tahun 8 Hijriah ketika Rasulullah SAW dan pasukan Muslim berhasil membebaskan Mekkah dengan damai. Jawabannya adalah Fathu Makkah."},
                { q: "Sahabat Nabi yang bertugas mengumandangkan azan pertama kali dalam Islam adalah...", options: ["Salman Al-Farisi", "Bilal bin Rabah", "Zaid bin Tsabit"], a: 1 ,materi: "Bilal bin Rabah dipilih langsung oleh Rasulullah SAW sebagai muazin pertama karena suaranya yang merdu dan lantang. Jawabannya adalah Bilal bin Rabah."},
                { q: "Khalifah yang berjasa membukukan mushaf Al-Qur'an menjadi satu standar bacaan adalah...", options: ["Umar bin Khattab", "Usman bin Affan", "Ali bin Abi Thalib"], a: 1 ,materi: "Pada masa kepemimpinannya, Usman bin Affan membentuk panitia penulisan ulang Al-Qur'an yang dikenal sebagai Mushaf Utsmani untuk menyeragamkan bacaan. Jawabannya adalah Usman bin Affan."},
                { q: "Nabi yang memiliki mukjizat dapat membelah Laut Merah dengan tongkatnya adalah...", options: ["Nabi Musa AS", "Nabi Isa AS", "Nabi Sulaiman AS"], a: 0 ,materi: "Atas izin Allah SWT, Nabi Musa AS memukulkan tongkatnya ke Laut Merah sehingga terbelah dan menyelamatkan Bani Israil dari kejaran Firaun. Jawabannya adalah Nabi Musa AS."},
            ],
            "Aqidah & Akhlak": [
                { q: "Sifat wajib bagi Allah SWT yang berarti Maha Esa adalah...", options: ["Wahdaniyah", "Qudrat", "Iradat"], a: 0, materi: "Wahdaniyah berarti Allah Maha Esa, baik zat-Nya, sifat-Nya, maupun perbuatan-Nya, serta tidak ada sekutu bagi-Nya. Jawabannya adalah Wahdaniyah." },
                { q: "Perilaku terpuji berupa berkata dan berbuat apa adanya tanpa kebohongan disebut...", options: ["Sidiq / Jujur", "Amanah", "Istiqamah"], a: 0, materi: "Sidiq atau jujur merupakan akhlak mulia yang menjadi teladan utama Nabi Muhammad SAW dalam ucapan maupun tindakan. Jawabannya adalah Sidiq / Jujur." },
                { q: "Asmaul Husna 'Ar-Rahman' memiliki arti Allah Maha...", options: ["Pengasih", "Penyayang", "Adil"], a: 0, materi: "Ar-Rahman bermakna Allah Maha Pengasih kepada seluruh makhluk-Nya di dunia tanpa terkecuali. Jawabannya adalah Pengasih." },
                { q: "Menyekutukan Allah SWT dengan sesuatu yang lain termasuk dosa besar yang disebut...", options: ["Syirik", "Riya", "Takabur"], a: 0, materi: "Syirik adalah perbuatan menyamakan selain Allah dengan Allah dalam hal ketuhanan dan ibadah. Jawabannya adalah Syirik." },
                { q: "Sikap sombong dan membanggakan diri sendiri di hadapan orang lain disebut...", options: ["Takabur", "Tawadhu", "Qanaah"], a: 0, materi: "Takabur adalah akhlak tercela berupa merasa diri lebih hebat dan merendahkan orang lain. Jawabannya adalah Takabur." },
                { q: "Sifat rendah hati dan tidak menyombongkan diri terhadap sesama manusia disebut...", options: ["Tawadhu", "Hasad", "Ghibah"], a: 0, materi: "Tawadhu mencerminkan ketundukan kepada kebenaran dan sikap menghormati orang lain tanpa memandang status. Jawabannya adalah Tawadhu." },
                { q: "Berbakti dan menghormati kedua orang tua dalam ajaran Islam dikenal dengan istilah...", options: ["Birrul Walidain", "Silaturahmi", "Husnuzan"], a: 0, materi: "Birrul Walidain merupakan kewajiban seorang anak untuk berbuat baik, taat dalam kebaikan, dan mendoakan kedua orang tua. Jawabannya adalah Birrul Walidain." },
                { q: "Perbuatan membicarakan keburukan atau aib orang lain di belakangnya disebut...", options: ["Ghibah", "Fitnah", "Namimah"], a: 0, materi: "Ghibah adalah menggunjing keburukan orang lain yang apabila orang tersebut mendengarnya ia tidak menyukainya. Jawabannya adalah Ghibah." },
                { q: "Sikap berbaik sangka kepada Allah SWT maupun kepada sesama manusia disebut...", options: ["Husnuzan", "Suuzan", "Tawakal"], a: 0, materi: "Husnuzan membuat hati menjadi tenang dan menjauhkan diri dari prasangka buruk yang belum tentu benar. Jawabannya adalah Husnuzan." },
                { q: "Menyerahkan segala hasil usaha dan urusan kepada Allah SWT setelah berikhtiar disebut...", options: ["Tawakal", "Qanaah", "Sabar"], a: 0, materi: "Tawakal dilakukan setelah seseorang berusaha semaksimal mungkin dan berdoa kepada Allah SWT. Jawabannya adalah Tawakal." },
                { q: "Sifat mustahil bagi Allah SWT yang merupakan kebalikan dari sifat Hayat (Hidup) adalah...", options: ["Maut (Mati)", "Fana (Binasa)", "Ajzun (Lemah)"], a: 0, materi: "Allah SWT Maha Hidup kekal selamanya sehingga mustahil bagi-Nya mengalami kematian (Maut). Jawabannya adalah Maut (Mati)." },
                { q: "Merasa cukup dan rela menerima segala pemberian rezeki dari Allah SWT disebut...", options: ["Qanaah", "Tamak", "Bakhil"], a: 0, materi: "Qanaah menjadikan seorang muslim bersyukur atas nikmat yang dimiliki dan terhindar dari sifat serakah. Jawabannya adalah Qanaah." },
                { q: "Melakukan amal ibadah bukan karena Allah, melainkan ingin dipuji manusia disebut...", options: ["Riya", "Ikhlas", "Zuhud"], a: 0, materi: "Riya dapat menghapus pahala amal perbuatan karena niat ibadah tidak ditujukan murni kepada Allah SWT. Jawabannya adalah Riya." },
                { q: "Hari dibangkitkannya seluruh manusia dari alam kubur untuk dimintai pertanggungjawaban disebut...", options: ["Yaumul Ba'ats", "Yaumul Mizan", "Yaumul Hisab"], a: 0, materi: "Yaumul Ba'ats adalah peristiwa kebangkitan manusia setelah tiupan sangkakala kedua Malaikat Israfil. Jawabannya adalah Yaumul Ba'ats." },
                { q: "Sifat wajib bagi rasul yang berarti dapat dipercaya dalam menjalankan tugasnya adalah...", options: ["Amanah", "Tabligh", "Fathanah"], a: 0, materi: "Para rasul memiliki sifat Amanah sehingga mustahil mereka berkhianat terhadap wahyu dan umatnya. Jawabannya adalah Amanah." }
            ],
            "Al-Qur'an & Hadits": [
                { q: "Surah pertama yang menjadi pembuka dalam mushaf Al-Qur'an adalah...", options: ["Al-Fatihah", "Al-Baqarah", "An-Nas"], a: 0, materi: "Surah Al-Fatihah terdiri atas 7 ayat dan wajib dibaca pada setiap rakaat dalam ibadah shalat. Jawabannya adalah Al-Fatihah." },
                { q: "Wahyu pertama yang diturunkan kepada Nabi Muhammad SAW adalah surah...", options: ["Al-'Alaq ayat 1-5", "Al-Muddatstsir ayat 1-7", "Al-Maidah ayat 3"], a: 0, materi: "Surah Al-'Alaq ayat 1–5 diturunkan di Gua Hira melalui Malaikat Jibril dengan perintah pertama membaca (Iqra). Jawabannya adalah Al-'Alaq ayat 1-5." },
                { q: "Jumlah keseluruhan surah di dalam Al-Qur'an adalah...", options: ["114 surah", "110 surah", "120 surah"], a: 0, materi: "Al-Qur'an terbagi ke dalam 30 juz dan tersusun atas 114 surah, dimulai dari Al-Fatihah hingga An-Nas. Jawabannya adalah 114 surah." },
                { q: "Surah yang turun sebelum Nabi Muhammad SAW hijrah ke Madinah disebut golongan surah...", options: ["Makkiyah", "Madaniyah", "Muhkamat"], a: 0, materi: "Surah Makkiyah umumnya berisi penguatan akidah dan keimanan dengan ayat-ayat yang relatif pendek. Jawabannya adalah Makkiyah." },
                { q: "Surah terpanjang dalam Al-Qur'an yang terdiri atas 286 ayat adalah...", options: ["Al-Baqarah", "Ali 'Imran", "An-Nisa"], a: 0, materi: "Al-Baqarah merupakan surah kedua dalam Al-Qur'an dan memiliki jumlah ayat terbanyak. Jawabannya adalah Al-Baqarah." },
                { q: "Surah terpendek dalam Al-Qur'an yang hanya terdiri atas 3 ayat adalah...", options: ["Al-Kautsar", "Al-Ikhlas", "Al-Falaq"], a: 0, materi: "Surah Al-Kautsar terdiri dari tiga ayat pendek yang menerangkan nikmat melimpah bagi Rasulullah SAW. Jawabannya adalah Al-Kautsar." },
                { q: "Hukum bacaan nun sukun atau tanwin yang dibaca jelas tanpa dengung disebut...", options: ["Izhar Halqi", "Idgham Bighunnah", "Ikhfa Haqiqi"], a: 0, materi: "Izhar Halqi terjadi apabila nun sukun atau tanwin bertemu salah satu dari enam huruf tenggorokan. Jawabannya adalah Izhar Halqi." },
                { q: "Segala perkataan, perbuatan, dan ketetapan yang bersumber dari Nabi Muhammad SAW disebut...", options: ["Hadits / Sunnah", "Ijma", "Qiyas"], a: 0, materi: "Hadits menjadi sumber hukum Islam kedua setelah Al-Qur'an untuk menjelaskan tata cara ibadah dan muamalah. Jawabannya adalah Hadits / Sunnah." },
                { q: "Malam turunnya Al-Qur'an pertama kali pada bulan Ramadhan diperingati sebagai peristiwa...", options: ["Nuzulul Qur'an", "Isra Mikraj", "Maulid Nabi"], a: 0, materi: "Nuzulul Qur'an menandai awal diturunkannya wahyu Al-Qur'an sebagai petunjuk bagi umat manusia. Jawabannya adalah Nuzulul Qur'an." },
                { q: "Ilmu yang mempelajari tata cara membaca Al-Qur'an dengan baik dan benar sesuai makhrajnya disebut...", options: ["Ilmu Tajwid", "Ilmu Tafsir", "Ilmu Kalam"], a: 0, materi: "Ilmu Tajwid membantu pembaca Al-Qur'an melafalkan setiap huruf dengan tepat agar tidak mengubah makna ayat. Jawabannya adalah Ilmu Tajwid." },
                { q: "Surah penutup atau urutan ke-114 dalam susunan mushaf Al-Qur'an adalah...", options: ["An-Nas", "Al-Falaq", "Al-Lahab"], a: 0, materi: "Surah An-Nas berisi permohonan perlindungan kepada Allah SWT dari kejahatan bisikan setan dan manusia. Jawabannya adalah An-Nas." },
                { q: "Hukum bacaan membalikkan bunyi nun sukun atau tanwin menjadi mim ketika bertemu huruf Ba disebut...", options: ["Iqlab", "Idgham Bilaghunnah", "Izhar Syafawi"], a: 0, materi: "Iqlab hanya memiliki satu huruf, yaitu huruf Ba (ب), dengan cara membaca yang disertai dengung. Jawabannya adalah Iqlab." },
                { q: "Kumpulan surah-surah pendek pada bagian akhir Al-Qur'an (Juz 30) sering dikenal dengan sebutan...", options: ["Juz 'Amma", "Juz Tabarak", "Juz Qad Sami'a"], a: 0, materi: "Dinamakan Juz 'Amma karena diawali oleh surah An-Naba yang dimulai dengan kata 'Amma. Jawabannya adalah Juz 'Amma." },
                { q: "Salah satu ulama perawi hadits terkenal yang menyusun kitab Shahih Bukhari adalah...", options: ["Imam Bukhari", "Imam Syafi'i", "Imam Ghazali"], a: 0, materi: "Imam Bukhari merupakan ahli hadits terkemuka yang menyeleksi hadits-hadits shahih dengan sanad yang sangat ketat. Jawabannya adalah Imam Bukhari." },
                { q: "Membaca Al-Qur'an dengan nada tenang, perlahan, dan memperhatikan hukum tajwid disebut...", options: ["Tartil", "Hadr", "Tadwir"], a: 0, materi: "Membaca secara tartil dianjurkan dalam Al-Qur'an agar pembaca dapat merenungi makna setiap ayat yang dibaca. Jawabannya adalah Tartil." }
            ],
            "Tokoh & Kebudayaan Islam": [
                { q: "Sembilan ulama penyebar agama Islam di Pulau Jawa dikenal dengan sebutan...", options: ["Wali Songo", "Khulafaur Rasyidin", "Tabi'in"], a: 0, materi: "Wali Songo menyebarkan Islam di tanah Jawa melalui pendekatan budaya, pendidikan pesantren, dan kesenian. Jawabannya adalah Wali Songo." },
                { q: "Anggota Wali Songo yang berdakwah menggunakan media kesenian wayang kulit adalah...", options: ["Sunan Kalijaga", "Sunan Ampel", "Sunan Kudus"], a: 0, materi: "Sunan Kalijaga memadukan nilai-nilai ajaran Islam ke dalam pertunjukan wayang dan tembang tradisional agar mudah diterima masyarakat. Jawabannya adalah Sunan Kalijaga." },
                { q: "Kerajaan Islam pertama yang berdiri di wilayah Nusantara adalah...", options: ["Samudera Pasai", "Kerajaan Demak", "Kesultanan Banten"], a: 0, materi: "Kesultanan Samudera Pasai terletak di pesisir utara Sumatera (Aceh) dengan raja pertamanya Sultan Malik Al-Saleh. Jawabannya adalah Samudera Pasai." },
                { q: "Ilmuwan muslim yang dikenal sebagai Bapak Kedokteran Modern dan menulis kitab Al-Qanun fi At-Tibb adalah...", options: ["Ibnu Sina", "Al-Khawarizmi", "Ibnu Battuta"], a: 0, materi: "Karya-karya medis Ibnu Sina (Avicenna) menjadi rujukan utama ilmu kedokteran di dunia Timur maupun Barat selama berabad-abad. Jawabannya adalah Ibnu Sina." },
                { q: "Ilmuwan muslim penemu konsep aljabar dan angka nol dalam matematika adalah...", options: ["Al-Khawarizmi", "Al-Biruni", "Jabir bin Hayyan"], a: 0, materi: "Nama Al-Khawarizmi menjadi asal mula istilah algoritma dan karyanya meletakkan dasar ilmu aljabar modern. Jawabannya adalah Al-Khawarizmi." },
                { q: "Lembaga pendidikan Islam tradisional tertua di Indonesia yang dipimpin oleh seorang Kiai disebut...", options: ["Pondok Pesantren", "Madrasah Aliyah", "Majelis Taklim"], a: 0, materi: "Pondok pesantren berperan besar dalam mencetak generasi ulama serta menanamkan nilai keislaman dan kebangsaan. Jawabannya adalah Pondok Pesantren." },
                { q: "Kalender Islam yang perhitungannya didasarkan pada peredaran bulan mengelilingi bumi adalah kalender...", options: ["Hijriah", "Masehi", "Saka"], a: 0, materi: "Penanggalan Hijriah ditetapkan pada masa Khalifah Umar bin Khattab dengan menjadikan peristiwa hijrah Nabi sebagai tahun pertama. Jawabannya adalah Hijriah." },
                { q: "Seni menulis indah huruf-huruf Arab yang sering menghiasi dinding masjid disebut...", options: ["Kaligrafi", "Relief", "Mozaik"], a: 0, materi: "Kaligrafi merupakan salah satu cabang seni rupa Islam yang menampilkan keindahan ayat-ayat Al-Qur'an dan kalimat thayyibah. Jawabannya adalah Kaligrafi." },
                { q: "Anggota Wali Songo yang mendirikan pusat pendidikan Islam di Surabaya (Ampeldenta) adalah...", options: ["Sunan Ampel", "Sunan Muria", "Sunan Gunung Jati"], a: 0, materi: "Sunan Ampel (Raden Rahmat) mendidik banyak kader pendakwah di Ampeldenta Surabaya, termasuk Sunan Giri dan Raden Patah. Jawabannya adalah Sunan Ampel." },
                { q: "Pendiri organisasi Islam Muhammadiyah di Yogyakarta pada tahun 1912 adalah...", options: ["K.H. Ahmad Dahlan", "K.H. Hasyim Asy'ari", "Haji Samanhudi"], a: 0, materi: "K.H. Ahmad Dahlan mendirikan Muhammadiyah untuk memajukan pendidikan, kesehatan, dan pembaruan pemahaman Islam di Indonesia. Jawabannya adalah K.H. Ahmad Dahlan." },
                { q: "Pendiri organisasi Islam Nahdlatul Ulama (NU) di Surabaya pada tahun 1926 adalah...", options: ["K.H. Hasyim Asy'ari", "K.H. Ahmad Dahlan", "Buya Hamka"], a: 0, materi: "K.H. Hasyim Asy'ari mendirikan Nahdlatul Ulama bersama para ulama pesantren untuk menjaga tradisi Ahlussunnah wal Jama'ah. Jawabannya adalah K.H. Hasyim Asy'ari." },
                { q: "Masjid peninggalan Wali Songo yang terkenal dengan menara bercorak akulturasi budaya Hindu-Jawa berada di kota...", options: ["Kudus", "Cirebon", "Gresik"], a: 0, materi: "Masjid Menara Kudus dibangun oleh Sunan Kudus dengan mempertahankan arsitektur lokal sebagai wujud toleransi budaya. Jawabannya adalah Kudus." },
                { q: "Panglima perang muslim yang berhasil membebaskan kota Yerusalem pada masa Perang Salib adalah...", options: ["Salahuddin Al-Ayyubi", "Tariq bin Ziyad", "Khalid bin Walid"], a: 0, materi: "Salahuddin Al-Ayyubi dikenal sebagai pemimpin yang gagah berani sekaligus berakhlak mulia dan pemaaf terhadap lawan. Jawabannya adalah Salahuddin Al-Ayyubi." },
                { q: "Bangunan makam megah peninggalan Dinasti Mughal di India yang menjadi keajaiban dunia adalah...", options: ["Taj Mahal", "Istana Alhambra", "Masjid Cordoba"], a: 0, materi: "Taj Mahal dibangun oleh Kaisar Shah Jahan di Agra sebagai mahakarya arsitektur Islam bercorak Persia-India. Jawabannya adalah Taj Mahal." },
                { q: "Tradisi perayaan memperingati hari kelahiran Nabi Muhammad SAW di Indonesia dikenal dengan istilah...", options: ["Maulid Nabi / Sekaten", "Nisfu Sya'ban", "Asyura"], a: 0, materi: "Peringatan Maulid Nabi dirayakan umat Islam dengan pembacaan shalawat, sirah nabawiyah, dan sedekah. Jawabannya adalah Maulid Nabi / Sekaten." }
            ]

        }
    },
    "sejarah_indonesia": {
        name: "Sejarah Indonesia",
        subCategories: {
            "Awal periode baru": [
                { q: "Kapan proklamasi kemerdekaan Republik Indonesia dikumandangkan?", options: ["17 Agustus 1945", "18 Agustus 1945", "1 Juni 1945"], a: 0 ,materi: ""},
                { q: "Siapa tokoh yang menjahit bendera Sang Saka Merah Putih?", options: ["Fatmawati", "Kartini", "Cut Nyak Dien"], a: 0 ,materi: ""},
                { q: "Teks proklamasi kemerdekaan dibacakan di Jalan...", options: ["Pegangsaan Timur No. 56", "Malioboro No. 10", "Diponegoro No. 5"], a: 0 ,materi: ""},
                { q: "Siapa yang mengetik naskah proklamasi kemerdekaan Indonesia?", options: ["Sayuti Melik", "Sukarni", "B.M. Diah"], a: 0 ,},
                { q: "Tokoh yang merumuskan teks proklamasi di rumah Admiral Maeda adalah...", options: ["Soekarno, Hatta, dan Achmad Subardjo", "Sutan Sjahrir dan Amir", "Sudirman dan Oerip"], a: 0 ,},
                { q: "Organisasi pergerakan nasional pertama di Indonesia adalah...", options: ["Budi Utomo", "Sarikat Islam", "Indische Partij"], a: 0 ,},
                { q: "Sumpah Pemuda diikrarkan pada tanggal...", options: ["28 Oktober 1928", "20 Mei 1908", "10 November 1945"], a: 0 ,},
                { q: "Siapa tokoh yang memimpin perlawanan di Bali dengan perang Puputan Margarana?", options: ["I Gusti Ngurah Rai", "Pangeran Diponegoro", "Sultan Hasanuddin"], a: 0 ,},
                { q: "Peristiwa Rengasdengklok terjadi pada tanggal...", options: ["16 Agustus 1945", "17 Agustus 1945", "15 Agustus 1945"], a: 0 ,},
                { q: "Gelar Bapak Proklamator Indonesia disematkan kepada...", options: ["Soekarno dan Mohammad Hatta", "Soedirman dan Ki Hajar", "Tan Malaka dan Sjahrir"], a: 0 ,},
                { q: "Kapan Indonesia resmi menjadi Negara Kesatuan Republik Indonesia kembali?", options: ["17 Agustus 1950", "27 Desember 1949", "18 Agustus 1945", "1 Juni 1945"],a: 0 ,},
                { q: "Siapa presiden pertama Republik Indonesia?", options: ["Soekarno", "Soeharto", "Mohammad Hatta", "B.J. Habibie"], a: 0 ,},
                { q: "Apa kepanjangan dari PPKI?", options: ["Panitia Persiapan Kemerdekaan Indonesia", "Persatuan Pemuda Kemerdekaan Indonesia", "Panitia Perjuangan Kemerdekaan Indonesia", "Persatuan Pergerakan Kemerdekaan Indonesia"],a: 0 ,},
                { q: "Kapan peristiwa Rengasdengklok terjadi?", options: ["16 Agustus 1945", "17 Agustus 1945", "18 Agustus 1945", "10 November 1945"],a: 0 ,},
                { q: "Siapa wakil presiden pertama Indonesia?", options: ["Mohammad Hatta", "Sutan Sjahrir", "Ahmad Soebardjo", "Ki Hajar Dewantara"],a: 0 ,},
            ],
            "Pergerakan nasional": [
                { q: "Organisasi modern pertama di Indonesia yang didirikan pada 20 Mei 1908 adalah...", options: ["Budi Utomo", "Sarekat Islam", "Indische Partij"], a: 0, materi: "Kebangkitan nasional ditandai dengan munculnya organisasi modern yang berjuang melalui pendidikan, sosial, dan kesadaran berbangsa." },
                { q: "Peristiwa Sumpah Pemuda diperingati setiap tanggal...", options: ["28 Oktober", "17 Agustus", "10 November"], a: 0, materi: "Kongres Pemuda II menghasilkan ikrar bertumpah darah satu, berbangsa satu, dan berbahasa satu: Indonesia." },
                { q: "Tiga Serangkai merupakan tokoh pendiri organisasi...", options: ["Indische Partij", "Muhammadiyah", "Perhimpunan Indonesia"], a: 0, materi: "Douwes Dekker, Tjipto Mangunkusumo, dan Ki Hajar Dewantara mendirikan organisasi politik pertama yang terang-terangan menuntut kemerdekaan." },
                { q: "Lagu kebangsaan Indonesia Raya pertama kali diperdengarkan pada saat...", options: ["Kongres Pemuda II", "Proklamasi Kemerdekaan", "Sidang BPUPKI"], a: 0, materi: "W.R. Supratman memperkenalkan lagu ciptaannya melalui gesekan biola di hadapan para peserta kongres pemuda tahun 1928." },
                { q: "Bapak Pendidikan Nasional Indonesia yang mendirikan Taman Siswa adalah...", options: ["Ki Hajar Dewantara", "Dr. Soetomo", "H.O.S. Tjokroaminoto"], a: 0, materi: "Pendidikan menjadi salah satu jalur utama pergerakan nasional untuk mencerdaskan rakyat pribumi agar lepas dari kebodohan dan penjajahan." },
                { q: "Awal mula organisasi Sarekat Islam bernama Sarekat Dagang Islam yang didirikan oleh...", options: ["Haji Samanhudi", "K.H. Ahmad Dahlan", "K.H. Hasyim Asy'ari"], a: 0, materi: "Sarekat Dagang Islam awalnya dibentuk di Solo tahun 1911 untuk melindungi pedagang batik pribumi dari persaingan pedagang asing." },
                { q: "Tokoh perempuan asal Jawa Barat yang mendirikan Sakola Istri untuk memajukan pendidikan wanita adalah...", options: ["Dewi Sartika", "R.A. Kartini", "Cut Nyak Meutia"], a: 0, materi: "Perjuangan emansipasi perempuan pada masa pergerakan nasional banyak dilakukan melalui pendirian sekolah khusus perempuan." },
                { q: "Buku kumpulan surat R.A. Kartini yang diterbitkan oleh J.H. Abendanon berjudul...", options: ["Habis Gelap Terbitlah Terang", "Max Havelaar", "Indonesia Menggugat"], a: 0, materi: "Pemikiran Kartini tentang kesetaraan hak dan pendidikan bagi perempuan menginspirasi kaum pergerakan nasional." },
                { q: "Organisasi pergerakan yang didirikan oleh mahasiswa Indonesia di Belanda adalah...", options: ["Perhimpunan Indonesia", "Jong Java", "Tri Koro Dharmo"], a: 0, materi: "Para pelajar Indonesia di negeri Belanda aktif menyuarakan kemerdekaan Indonesia di forum internasional." },
                { q: "Judul pidato pembelaan Ir. Soekarno di depan pengadilan kolonial Bandung tahun 1930 adalah...", options: ["Indonesia Menggugat", "Lahirnya Pancasila", "Mencapai Indonesia Merdeka"], a: 0, materi: "Melalui pidato pembelaannya, Soekarno mengecam praktik imperialisme dan kolonialisme Belanda di hadapan hakim kolonial." },
                { q: "Organisasi pemuda yang menjadi cikal bakal lahirnya Jong Java adalah...", options: ["Tri Koro Dharmo", "Jong Sumatranen Bond", "Jong Celebes"], a: 0, materi: "Organisasi kepemudaan awalnya bersifat kedaerahan sebelum akhirnya melebur dalam semangat persatuan Sumpah Pemuda." },
                { q: "Tokoh yang mengetuai jalannya Kongres Pemuda II pada tahun 1928 adalah...", options: ["Sugondo Djojopuspito", "Muhammad Yamin", "Amir Sjarifuddin"], a: 0, materi: "Kongres Pemuda II dipimpin oleh perwakilan dari Perhimpunan Pelajar-Pelajar Indonesia (PPPI)." },
                { q: "Kongres Perempuan Indonesia I dilaksanakan pada tanggal 22 Desember 1928 di kota...", options: ["Yogyakarta", "Bandung", "Surabaya"], a: 0, materi: "Tanggal penyelenggaraan Kongres Perempuan Indonesia I kini diperingati setiap tahun sebagai Hari Ibu nasional." },
                { q: "Koran berbahasa Melayu yang didirikan oleh Tirto Adhi Soerjo sebagai sarana pergerakan adalah...", options: ["Medan Prijaji", "De Express", "Oetoesan Hindia"], a: 0, materi: "Pers nasional berperan penting menyebarkan gagasan nasionalisme dan mengkritik kebijakan pemerintah kolonial." },
                { q: "Politik Balas Budi yang diterapkan Belanda dan memicu lahirnya kaum terpelajar dikenal dengan nama...", options: ["Politik Etis", "Tanam Paksa", "Politik Pintu Terbuka"], a: 0, materi: "Program edukasi dalam Politik Etis membuka akses pendidikan modern bagi sebagian pribumi yang kelak memimpin pergerakan nasional." }
             ],
            "revolusi kemerdekaan": [
                { q: "Teks Proklamasi Kemerdekaan Indonesia diketik oleh...", options: ["Sayuti Melik", "Sukarni", "Ahmad Soebardjo"], a: 0, materi: "Setelah dirumuskan di rumah Laksamana Maeda, naskah proklamasi mengalami beberapa perubahan kecil sebelum diketik." },
                { q: "Peristiwa penculikan Soekarno dan Hatta oleh golongan pemuda ke luar kota dikenal sebagai peristiwa...", options: ["Rengasdengklok", "Bandung Lautan Api", "Palagan Ambarawa"], a: 0, materi: "Golongan pemuda mendesak agar proklamasi segera dilaksanakan tanpa menunggu janji kemerdekaan dari Jepang." },
                { q: "Pertempuran besar di Surabaya pada 10 November 1945 dipicu oleh tewasnya pemimpin pasukan Sekutu bernama...", options: ["Brigjen A.W.S. Mallaby", "Jenderal Sudirman", "Letjen Philip Christison"], a: 0, materi: "Perlawanan rakyat Surabaya mempertahankan kemerdekaan menjadi salah satu pertempuran paling heroik yang kini diperingati sebagai Hari Pahlawan." },
                { q: "Perjanjian antara Indonesia dan Belanda pada tahun 1949 yang menghasilkan pengakuan kedaulatan adalah...", options: ["Konferensi Meja Bundar", "Perjanjian Linggarjati", "Perjanjian Renville"], a: 0, materi: "Selain perjuangan fisik, diplomasi internasional dilakukan untuk mendapatkan pengakuan resmi atas kedaulatan Republik Indonesia." },
                { q: "Panglima Besar Tentara Keamanan Rakyat (TKR) pertama yang memimpin perang gerilya adalah...", options: ["Jenderal Sudirman", "Bung Tomo", "A.H. Nasution"], a: 0, materi: "Meski dalam kondisi sakit, taktik perang gerilya berhasil melemahkan posisi militer Belanda pada masa Agresi Militer." },
                { q: "Badan yang dibentuk Jepang untuk menyelidiki usaha-usaha persiapan kemerdekaan Indonesia adalah...", options: ["BPUPKI", "PPKI", "PETA"], a: 0, materi: "BPUPKI mengadakan sidang untuk merumuskan dasar negara dan rancangan undang-undang dasar sebelum kemerdekaan." },
                { q: "Tokoh perempuan yang menjahit bendera pusaka Sang Saka Merah Putih adalah...", options: ["Fatmawati", "S.K. Trimurti", "Rasuna Said"], a: 0, materi: "Bendera Merah Putih dijahit tangan oleh Ibu Fatmawati dan dikibarkan pertama kali pada 17 Agustus 1945." },
                { q: "Peristiwa pembumihangusan kota di Jawa Barat pada Maret 1946 agar tidak dijadikan markas Sekutu disebut...", options: ["Bandung Lautan Api", "Puputan Margarana", "Serangan Umum 1 Maret"], a: 0, materi: "Rakyat dan pejuang memilih membumihanguskan bangunan penting di Bandung selatan daripada jatuh ke tangan Sekutu dan NICA." },
                { q: "Tokoh pejuang yang memimpin pertempuran Puputan Margarana di Bali adalah...", options: ["I Gusti Ngurah Rai", "Wolter Mongisidi", "Robert Wolter"], a: 0, materi: "Pasukan Ciung Wanara bertempur hingga titik darah penghabisan melawan pasukan Belanda di Bali pada November 1946." },
                { q: "Ketika ibu kota Yogyakarta diduduki Belanda pada Desember 1948, dibentuk Pemerintahan Darurat Republik Indonesia (PDRI) di Bukittinggi yang dipimpin oleh...", options: ["Sjafruddin Prawiranegara", "Mohammad Hatta", "Sutan Sjahrir"], a: 0, materi: "PDRI dibentuk atas mandat Presiden Soekarno untuk membuktikan kepada dunia bahwa pemerintahan RI masih tetap ada." },
                { q: "Serangan Umum 1 Maret 1949 bertujuan untuk menunjukkan kepada dunia internasional bahwa TNI masih kuat dan berhasil menduduki kota...", options: ["Yogyakarta", "Jakarta", "Surabaya"], a: 0, materi: "Keberhasilan menduduki Yogyakarta selama 6 jam mematahkan propaganda Belanda di PBB bahwa RI sudah hancur." },
                { q: "Perjanjian diplomasi tahun 1948 yang dilaksanakan di atas kapal perang Amerika Serikat bernama...", options: ["USS Renville", "USS Missouri", "HMS Prince of Wales"], a: 0, materi: "Perjanjian Renville mempersempit wilayah kekuasaan Republik Indonesia hingga dikenal adanya Garis Van Mook." },
                { q: "Tokoh orator ulung yang membakar semangat arek-arek Suroboyo melalui siaran radio pada November 1945 adalah...", options: ["Bung Tomo", "Gubernur Suryo", "Doel Arnowo"], a: 0, materi: "Pidato berapi-api Bung Tomo di radio berhasil menyatukan semangat perlawanan rakyat Surabaya melawan tentara Sekutu." },
                { q: "Sidang PPKI pada tanggal 18 Agustus 1945 menetapkan Soekarno sebagai Presiden dan Wakil Presiden dijabat oleh...", options: ["Mohammad Hatta", "Sutan Sjahrir", "Amir Sjarifuddin"], a: 0, materi: "Sehari setelah proklamasi, PPKI mengesahkan UUD 1945 serta memilih Presiden dan Wakil Presiden pertama RI." },
                { q: "Peristiwa pertempuran mengusir pasukan Sekutu dari Ambarawa menuju Semarang dikenal dengan nama...", options: ["Palagan Ambarawa", "Pertempuran Medan Area", "Pertempuran Lima Hari"], a: 0, materi: "Taktik gelar supit urang yang dipimpin Kolonel Sudirman berhasil memukul mundur pasukan Sekutu dari Ambarawa." }
             ],
            "era reformasi": [
                { q: "Presiden Republik Indonesia yang menggantikan Soeharto pada Mei 1998 adalah...", options: ["B.J. Habibie", "Abdurrahman Wahid", "Megawati Soekarnoputri"], a: 0, materi: "Krisis moneter 1997–1998 dan gelombang demonstrasi mahasiswa mendorong pengunduran diri Presiden Soeharto dan dimulainya Era Reformasi." },
                { q: "Pemilihan umum presiden dan wakil presiden secara langsung oleh rakyat pertama kali dilaksanakan pada tahun...", options: ["2004", "1999", "2009"], a: 0, materi: "Hasil amandemen UUD 1945 mengubah mekanisme pemilihan presiden yang sebelumnya dipilih oleh MPR menjadi dipilih langsung oleh rakyat." },
                { q: "Salah satu agenda utama gerakan Reformasi 1998 adalah pemberantasan...", options: ["KKN (Korupsi, Kolusi, Nepotisme)", "Buta Huruf", "Swasembada Pangan"], a: 0, materi: "Tuntutan reformasi berfokus pada penegakan supremasi hukum, kebebasan pers, otonomi daerah, dan pemerintahan yang bersih." },
                { q: "Provinsi yang memisahkan diri dari Indonesia melalui jajak pendapat pada tahun 1999 adalah...", options: ["Timor Timur", "Aceh", "Papua"], a: 0, materi: "Pada masa pemerintahan Presiden B.J. Habibie, diadakan referendum yang membuat Timor Timur merdeka menjadi negara Timor Leste." },
                { q: "Lembaga negara baru yang dibentuk pada era reformasi untuk menangani pemberantasan tindak pidana korupsi adalah...", options: ["KPK", "BPK", "MA"], a: 0, materi: "Komisi Pemberantasan Korupsi (KPK) dibentuk berdasarkan UU No. 30 Tahun 2002 untuk memperkuat penegakan hukum terhadap korupsi." },
                { q: "Presiden perempuan pertama di Indonesia yang menjabat pada periode 2001–2004 adalah...", options: ["Megawati Soekarnoputri", "Sri Mulyani", "Tri Rismaharini"], a: 0, materi: "Megawati Soekarnoputri dilantik menggantikan Presiden Abdurrahman Wahid melalui Sidang Istimewa MPR tahun 2001." },
                { q: "Presiden ke-4 Republik Indonesia yang dikenal sebagai Bapak Pluralisme adalah...", options: ["Abdurrahman Wahid", "Susilo Bambang Yudhoyono", "B.J. Habibie"], a: 0, materi: "K.H. Abdurrahman Wahid (Gus Dur) mencabut larangan perayaan budaya Tionghoa dan menetapkan Imlek sebagai hari libur nasional." },
                { q: "Kebijakan pelimpahan wewenang dari pemerintah pusat kepada pemerintah daerah pada era reformasi dikenal sebagai...", options: ["Otonomi Daerah", "Sentralisasi", "Transmigrasi"], a: 0, materi: "Otonomi daerah memberikan keleluasaan bagi pemerintah provinsi dan kabupaten/kota untuk mengelola potensi wilayahnya sendiri." },
                { q: "Lembaga yudikatif baru hasil amandemen UUD 1945 yang berwenang menguji undang-undang terhadap UUD adalah...", options: ["Mahkamah Konstitusi (MK)", "Komisi Yudisial (KY)", "Mahkamah Agung (MA)"], a: 0, materi: "Mahkamah Konstitusi dibentuk pada tahun 2003 untuk menjaga konstitusionalitas undang-undang dan memutus sengketa hasil pemilu." },
                { q: "Presiden pertama Republik Indonesia yang terpilih secara langsung melalui Pemilu 2004 adalah...", options: ["Susilo Bambang Yudhoyono", "Joko Widodo", "B.J. Habibie"], a: 0, materi: "Susilo Bambang Yudhoyono berpasangan dengan Jusuf Kalla memenangkan pemilihan presiden langsung pertama di Indonesia." },
                { q: "Perjanjian damai antara Pemerintah Indonesia dan Gerakan Aceh Merdeka (GAM) pada tahun 2005 ditandatangani di kota...", options: ["Helsinki", "Jenewa", "Tokyo"], a: 0, materi: "Kesepakatan damai Helsinki mengakhiri konflik bersenjata berkepanjangan di Aceh setelah bencana tsunami tahun 2004." },
                { q: "Pada masa pemerintahan Presiden B.J. Habibie, kebebasan pers diperluas dengan menghapuskan kewajiban memiliki izin terbit bernama...", options: ["SIUPP", "SIM", "IMB"], a: 0, materi: "Penghapusan Surat Izin Usaha Penerbitan Pers (SIUPP) menandai berakhirnya pembredelan media massa secara sepihak oleh pemerintah." },
                { q: "Amandemen terhadap Undang-Undang Dasar 1945 pada era reformasi dilakukan oleh MPR sebanyak...", options: ["4 kali", "2 kali", "5 kali"], a: 0, materi: "Amandemen UUD 1945 dilakukan bertahap pada tahun 1999, 2000, 2001, dan 2002 untuk memperkuat sistem demokrasi dan pembatasan masa jabatan presiden." },
                { q: "Tragedi penembakan empat mahasiswa Universitas Trisakti yang memicu gelombang demonstrasi besar terjadi pada tanggal...", options: ["12 Mei 1998", "21 Mei 1998", "10 November 1998"], a: 0, materi: "Gugurnya empat mahasiswa Trisakti memicu kerusuhan massa dan menduduki gedung MPR/DPR hingga Presiden Soeharto mengundurkan diri." },
                { q: "Bencana alam gempa bumi dan tsunami dahsyat yang melanda Aceh dan Nias terjadi pada tanggal...", options: ["26 Desember 2004", "27 Mei 2006", "28 September 2018"], a: 0, materi: "Tsunami Aceh 2004 menjadi salah satu bencana kemanusiaan terbesar yang memicu solidaritas bantuan nasional maupun internasional." }
            ],

            "periode lama": [
                { q: "Kerajaan Hindu tertua di Indonesia berdasarkan yupa adalah...", options: ["Kutai", "Tarumanegara", "Sriwijaya"], a: 0 ,},
                { q: "Candi Borobudur merupakan peninggalan dari kerajaan bercorak...", options: ["Buddha", "Hindu", "Islam"], a: 0 },
                { q: "Raja terkenal dari Kerajaan Singasari yang mencetuskan Sumpah Palapa adalah...", options: ["Hayam Wuruk", "Gajah Mada", "Kertanegara"], a: 1 ,},
                { q: "Kerajaan Islam pertama di pulau Jawa adalah...", options: ["Demak", "Samudera Pasai", "Mataram Islam"], a: 0 ,},
                { q: "Peninggalan berupa prasasti Tugu berasal dari kerajaan...", options: ["Tarumanegara", "Kutai", "Majapahit"], a: 0 ,},
                { q: "Sultan Hasanuddin dijuluki sebagai Ayam Jantan dari...", options: ["Timur", "Barat", "Selatan"], a: 0 ,},
                { q: "Pangeran Diponegoro memimpin perang melawan Belanda pada tahun...", options: ["1825 - 1830", "1908 - 1912", "1942 - 1945"], a: 0 ,},
                { q: "Cut Nyak Dien adalah pahlawan nasional wanita yang berasal dari...", options: ["Aceh", "Sumatera Barat", "Maluku"], a: 0 ,},
                { q: "Pelaut Portugis yang pertama kali mendarat di Malaka adalah...", options: ["Alfonso de Albuquerque", "Cornelis de Houtman", "Magelhaens"], a: 0 ,},
                { q: "Benteng Vredeburg merupakan peninggalan sejarah yang terletak di kota...", options: ["Yogyakarta", "Semarang", "Surabaya"], a: 0 ,},
                { q: "Kitab Negarakertagama merupakan karya sastra yang ditulis pada masa kerajaan...",options: ["Majapahit", "Sriwijaya", "Kutai", "Tarumanegara"],a: 0 ,materi: "Karya sastra pada masa kerajaan Hindu-Buddha digunakan untuk mencatat kehidupan kerajaan, perjalanan sejarah, serta kebesaran para penguasa."},
                { q: "Siapa tokoh yang mengucapkan Sumpah Palapa?", options: ["Gajah Mada", "Hayam Wuruk", "Ken Arok", "Raden Wijaya"],a: 0 ,materi: "Dalam sejarah kerajaan Nusantara, terdapat tokoh penting yang memiliki cita-cita besar untuk menyatukan berbagai wilayah kepulauan di bawah satu kekuasaan."},
                { q: "Apa fungsi utama candi pada masa kerajaan Hindu-Buddha?", options: ["Tempat ibadah", "Tempat perdagangan", "Tempat tinggal rakyat", "Tempat penyimpanan senjata"],a: 0 ,materi: "Candi merupakan salah satu peninggalan sejarah yang memiliki nilai keagamaan, kebudayaan, dan arsitektur pada masa kerajaan kuno di Indonesia."},
                { q: "Apa tujuan utama bangsa Eropa datang ke Nusantara pada awal kedatangannya?", options: ["Mencari rempah-rempah", "Membangun sekolah", "Menyebarkan teknologi", "Mencari tempat wisata"],a: 0 ,materi: "Kepulauan Nusantara memiliki kekayaan alam yang menarik perhatian bangsa asing. Hubungan perdagangan kemudian berkembang dan memengaruhi kehidupan masyarakat Indonesia."},
                { q: "Organisasi dagang Belanda yang memiliki hak istimewa di Nusantara disebut...", options: ["VOC", "EIC", "PETA", "BPUPKI"],a: 0 ,materi: "Pada masa kolonial, bangsa Eropa membentuk organisasi perdagangan untuk menguasai jalur perdagangan dan memperoleh keuntungan dari kekayaan alam Nusantara."}

            ]
        }
    },
    "pjok": {
        name: "PJOK",
        subCategories: {
            "bola voli": [
                { q: "Induk organisasi bola voli di Indonesia adalah...", options: ["PBVSI", "PSSI", "PERBASI"], a: 0 ,materi: "Persatuan Bola Voli Seluruh Indonesia didirikan pada 22 Januari 1955 untuk menaungi pembinaan atlet serta kompetisi bola voli di tingkat nasional. Jawabannya adalah PBVSI."},
                { q: "Teknik memukul bola dari atas garis belakang lapangan dalam voli disebut...", options: ["Service", "Smash", "Passing"], a: 0 ,materi: "Pukulan pembuka dari belakang garis akhir lapangan ini dilakukan untuk memulai reli permainan sekaligus menjadi serangan pertama ke area lawan. Jawabannya adalah Service."},
                { q: "Jumlah pemain bola voli setiap regu di lapangan adalah...", options: ["6 orang", "5 orang", "11 orang"], a: 0 ,materi: "Dalam pertandingan bola voli indoor standar, setiap tim memainkan enam orang pemain inti yang terbagi dalam tiga posisi barisan depan dan tiga barisan belakang. Jawabannya adalah 6 orang."},
                { q: "Teknik dasar untuk mengoper bola kepada teman dalam voli adalah...", options: ["Passing", "Dribbling", "Heading"], a: 0 ,materi: "Mengumpan atau mengoper bola kepada rekan setim menggunakan kedua lengan bawah maupun jari-jari tangan di atas kepala bertujuan membangun pola serangan. Jawabannya adalah Passing."},
                { q: "Pukulan keras menukik ke daerah lawan untuk mencetak poin disebut...", options: ["Smash", "Block", "Service"], a: 0 ,materi: "Serangan utama dalam bola voli dilakukan dengan melompat tinggi di dekat net dan memukul bola sekeras mungkin menuju area kosong pertahanan lawan. Jawabannya adalah Smash."},
                { q: "Posisi pemain yang bertugas khusus sebagai bertahan dalam bola voli disebut...", options: ["Libero", "Setter", "Spiker"], a: 0 ,materi: "Pemain bertahan khusus ini mengenakan seragam berbeda warna, bertugas menerima servis serta menahan serangan lawan, namun tidak diperbolehkan melakukan smash maupun servis. Jawabannya adalah Libero."},
                { q: "Setiap satu set dalam permainan bola voli umumnya dimenangkan tim yang mencapai angka...", options: ["25", "15", "20"], a: 0 ,materi: "Menggunakan sistem rally point pada set pertama hingga keempat, sebuah tim dinyatakan memenangkan set apabila lebih dulu meraih 25 poin dengan selisih minimal dua angka. Jawabannya adalah 25."},
                { q: "Organisasi bola voli internasional adalah...", options: ["FIVB", "FIFA", "FIBA"], a: 0 , materi: "Federation Internationale de Volleyball adalah badan induk olahraga bola voli dunia yang bermarkas di Swiss dan mengatur peraturan resmi pertandingan internasional. Jawabannya adalah FIVB."},
                { q: "Teknik bendungan untuk menahan serangan lawan di atas net disebut...", options: ["Blocking", "Passing", "Service"], a: 0 ,materi: "Pertahanan lini depan ini dilakukan satu hingga tiga pemain dengan melompat sambil menjulurkan kedua tangan lurus ke atas net guna memantulkan kembali smash lawan. Jawabannya adalah Blocking."},
                { q: "Ukuran standar tinggi net bola voli untuk putra adalah...", options: ["2,43 meter", "2,24 meter", "2,50 meter"], a: 0 ,materi: "Berdasarkan ketetapan peraturan resmi permainan bola voli internasional, jaring net untuk kategori putra dipasang tepat pada ketinggian 2,43 meter. Jawabannya adalah 2,43 meter."},
                { q: "Ukuran standar tinggi net bola voli untuk putri adalah...", options: ["2,24 meter", "2,43 meter", "2,15 meter", "2,30 meter"], a: 0,materi: "Ukuran standar tinggi net bola voli untuk kategori putri adalah 2,24 meter, sedangkan untuk kategori putra adalah 2,43 meter." },
                { q: "Panjang dan lebar standar lapangan bola voli adalah...", options: ["18 m x 9 m", "20 m x 10 m", "16 m x 8 m", "22 m x 11 m"], a: 0,materi: "Lapangan bola voli berbentuk persegi panjang dengan ukuran standar internasional panjang 18 meter dan lebar 9 meter." },
                { q: "Pemain yang bertugas mengatur serangan atau mengumpan bola kepada smasher disebut...", options: ["Tosser (Setter)", "Libero", "Blocker", "Server"], a: 0,materi: "Tosser atau setter adalah pemain yang bertugas mengatur jalannya serangan sekaligus memberikan umpan matang kepada smasher." },
                { q: "Teknik dasar untuk menerima dan menahan pukulan smash keras dari lawan disebut...", options: ["Passing bawah", "Passing atas", "Servis atas", "Blocking"], a: 0,materi: "Passing bawah merupakan teknik dasar menggunakan kedua lengan yang dirapatkan untuk menerima servis atau menahan smash keras lawan." },
                { q: "Pergeseran posisi pemain dalam permainan bola voli dilakukan searah dengan...", options: ["Jarum jam", "Lawan arah jarum jam", "Bebas sesuai keinginan", "Diagonal lapangan"], a: 0,materi: "Setiap kali sebuah regu berhasil merebut hak servis dari lawan, pemain di lapangan wajib melakukan rotasi posisi searah jarum jam." }
            ],
            "senam mentari pagi": [
                { q: "Apa tujuan utama diadakannya Senam Mentari Pagi bagi para peserta?", options: ["Melatih teknik pernapasan di bawah air","Mempersiapkan atlet untuk kompetisi angkat beban","Meningkatkan kebugaran jasmani, semangat, dan keceriaan sebelum memulai aktivitas"], a: 2 ,materi: "Senam pagi dirancang sebagai aktivitas fisik ringan hingga sedang untuk menyegarkan tubuh dan membangkitkan suasana hati positif sebelum belajar atau bekerja. Jawabannya adalah Meningkatkan kebugaran jasmani, semangat, dan keceriaan sebelum memulai aktivitas." },
                { q: "Gerakan apa yang umumnya dilakukan terlebih dahulu saat pemanasan Senam Mentari Pagi?", options: ["Peregangan otot dan persendian dari kepala hingga kaki secara bertahap","Lari sprint jarak jauh secepat mungkin","Melakukan lompat tinggi secara terus-menerus"], a: 0 ,materi: "Pemanasan bertujuan menaikkan suhu tubuh secara perlahan dan melemaskan otot serta sendi agar terhindar dari risiko cedera saat masuk gerakan inti. Jawabannya adalah Peregangan otot dan persendian dari kepala hingga kaki secara bertahap." },
                { q: "Apa manfaat utama Senam Mentari Pagi bagi sistem kardiovaskular?", options: ["Menurunkan kapasitas paru-paru","Membantu meningkatkan sirkulasi darah dan menjaga kesehatan jantung","Menyebabkan penurunan kekuatan otot"], a: 1 ,materi: "Gerakan senam yang ritmis melatih kerja jantung memompa darah lebih optimal sehingga aliran oksigen ke seluruh tubuh menjadi lancar. Jawabannya adalah Membantu meningkatkan sirkulasi darah dan menjaga kesehatan jantung." },
                { q: "Bagaimana karakteristik musik yang cocok untuk mengiringi Senam Mentari Pagi?", options: ["Suara alam tanpa irama musik","Bertempo ceria, bersemangat, dan memiliki ketukan yang teratur","Bertempo sangat lambat dan bernuansa sedih"], a: 1},
                { q: "Mengapa Senam Mentari Pagi dianjurkan dilakukan di luar ruangan pada pagi hari?", options: ["Karena aktivitas olahraga tidak boleh dilakukan di dalam ruangan","Agar peserta mendapatkan udara segar dan paparan sinar matahari pagi","Agar peserta tidak terlihat oleh instruktur"], a: 1 ,materi: "Iringan musik berirama ceria dengan ketukan stabil memudahkan peserta menyamakan tempo gerakan sekaligus meningkatkan motivasi berolahraga. Jawabannya adalah Bertempo ceria, bersemangat, dan memiliki ketukan yang teratur." },
                { q: "Dalam senam aerobik, kapan pergantian variasi gerakan biasanya dilakukan agar sesuai dengan irama musik?", options: ["Pada awal rangkaian hitungan atau sesuai aba-aba instruktur","Secara acak tanpa mengikuti irama","Hanya pada hitungan ke-3 dan ke-7"], a: 0 ,materi: "Senam berirama menggunakan pola hitungan 1 sampai 8 sehingga transisi gerakan dilakukan tepat pada awal hitungan baru mengikuti komando instruktur. Jawabannya adalah Pada awal rangkaian hitungan atau sesuai aba-aba instruktur." },
                { q: "Mengapa perpindahan dari gerakan pemanasan ke gerakan inti harus dilakukan secara bertahap?", options: ["Agar durasi senam menjadi lebih singkat","Agar peserta tidak perlu mengikuti urutan gerakan","Agar jantung dan otot dapat beradaptasi dengan peningkatan intensitas latihan"], a: 2 ,materi: "Peningkatan intensitas secara bertahap mencegah lonjakan detak jantung mendadak serta mengurangi risiko kram atau ketegangan otot. Jawabannya adalah Agar jantung dan otot dapat beradaptasi dengan peningkatan intensitas latihan." },
                { q: "Apa fungsi utama pengaturan jarak dan barisan saat ratusan siswa SMKN 1 SUMBERASIH mengikuti Senam Mentari Pagi?", options: ["Mencegah benturan antar peserta dan memberikan ruang gerak yang cukup","Mengurangi volume suara musik","Membatasi jumlah peserta yang berkeringat"], a: 0 ,materi: "Jarak rentang tangan yang teratur menjamin keamanan dan keleluasaan setiap peserta saat mengayunkan lengan maupun melangkahkan kaki. Jawabannya adalah Mencegah benturan antar peserta dan memberikan ruang gerak yang cukup." },
                { q: "Apa tujuan utama gerakan pendinginan (cool-down) setelah Senam Mentari Pagi?", options: ["Membantu menurunkan denyut jantung secara bertahap dan merilekskan otot","Menggantikan kebutuhan minum air setelah olahraga","Memaksa otot melakukan peregangan secara berlebihan"], a: 0 , materi: "Pendinginan mengembalikan kondisi detak jantung, tekanan darah, dan suhu tubuh ke keadaan normal secara perlahan setelah beraktivitas fisik. Jawabannya adalah Membantu menurunkan denyut jantung secara bertahap dan merilekskan otot." },
                { q: "Sikap apa yang mencerminkan kerja sama dan kedisiplinan saat mengikuti Senam Mentari Pagi bersama?", options: ["Menjaga kekompakan gerakan dan mengikuti aba-aba instruktur","Melakukan gerakan sendiri agar terlihat paling menonjol","Berhenti sesuka hati tanpa mengikuti instruksi"], a: 0 ,materi: "Senam massal melatih keseragaman gerak, kebersamaan, serta kepatuhan peserta terhadap arahan pemandu senam. Jawabannya adalah Menjaga kekompakan gerakan dan mengikuti aba-aba instruktur." },
                { q: "Urutan sistematika pelaksanaan Senam Mentari Pagi yang benar adalah...", options: ["Pemanasan, gerakan inti, dan pendinginan","Gerakan inti, pendinginan, dan pemanasan","Pendinginan, pemanasan, dan gerakan inti"], a: 0,materi: "Setiap sesi senam kebugaran wajib diawali persiapan otot, dilanjutkan latihan utama dengan intensitas lebih tinggi, dan ditutup relaksasi. Jawabannya adalah Pemanasan, gerakan inti, dan pendinginan." },
                { q: "Pakaian yang paling tepat digunakan saat mengikuti Senam Mentari Pagi adalah...", options: ["Pakaian olahraga yang menyerap keringat dan sepatu olahraga","Seragam formal lengkap dengan sepatu pantofel","Jaket tebal berbahan kulit"], a: 0,materi: "Pakaian berbahan ringan yang menyerap keringat serta alas kaki yang tepat memberikan kenyamanan dan melindungi kaki dari cedera saat bergerak aktif. Jawabannya adalah Pakaian olahraga yang menyerap keringat dan sepatu olahraga." },
                { q: "Apa fungsi pengaturan pernapasan yang teratur selama melakukan gerakan senam?", options: ["Menjaga pasokan oksigen ke otot agar tubuh tidak cepat lelah","Membuat gerakan menjadi lebih lambat","Menghentikan pengeluaran keringat"], a: 0,materi: "Bernapas secara teratur dengan menarik napas melalui hidung dan mengembuskannya lewat mulut membantu suplai oksigen tetap stabil selama berolahraga. Jawabannya adalah Menjaga pasokan oksigen ke otot agar tubuh tidak cepat lelah." },
                { q: "Unsur kebugaran jasmani yang paling dominan dilatih dalam gerakan Senam Mentari Pagi adalah...", options: ["Kelenturan, koordinasi gerak, dan daya tahan jantung-paru","Kekuatan mengangkat beban maksimal","Kecepatan lari jarak pendek"], a: 0, materi: "Kombinasi ayunan tangan, langkah kaki, dan irama musik melatih keselarasan gerak tubuh sekaligus daya tahan kardiorespirasi. Jawabannya adalah Kelenturan, koordinasi gerak, dan daya tahan jantung-paru." },
                { q: "Dampak positif rutin mengikuti Senam Mentari Pagi bagi siswa di sekolah adalah...", options: ["Meningkatkan konsentrasi dan kesiapan fisik saat mengikuti pelajaran","Membuat tubuh mudah mengantuk di kelas","Mengurangi waktu istirahat siang"], a: 0, materi: "Aliran oksigen yang lancar ke otak setelah senam pagi membuat siswa lebih segar, fokus, dan siap menerima materi pembelajaran. Jawabannya adalah Meningkatkan konsentrasi dan kesiapan fisik saat mengikuti pelajaran."}
            ],
            "bola sepak": [
                { q: "Induk organisasi sepak bola di Indonesia adalah...", options: ["PBVSI", "PSSI", "PERBASI"], a: 1 ,materi: "Persatuan Sepak Bola Seluruh Indonesia (PSSI) didirikan pada 19 April 1930 dan bertugas menaungi seluruh kompetisi sepak bola nasional. Jawabannya adalah PSSI." },
                { q: "Berapa jumlah pemain sepak bola dalam satu tim di lapangan?", options: ["6 orang", "10 orang", "11 orang"], a: 2 ,materi: "Dalam pertandingan resmi sepak bola lapangan besar, setiap tim menurunkan 11 pemain yang terdiri atas 10 pemain lapangan dan 1 penjaga gawang. Jawabannya adalah 11 orang." },
                { q: "Teknik mengoper bola kepada teman satu tim disebut...", options: ["Passing", "Shooting", "Heading"], a: 0 ,materi: "Passing merupakan teknik dasar memindahkan bola dari satu pemain ke rekan setim menggunakan kaki bagian dalam, luar, maupun punggung kaki. Jawabannya adalah Passing." },
                { q: "Teknik menendang bola ke arah gawang untuk mencetak gol disebut...", options: ["Dribbling", "Shooting", "Throw-in"], a: 1 ,materi: "Shooting adalah tendangan keras dan terarah menuju gawang lawan dengan tujuan menghasilkan gol. Jawabannya adalah Shooting." },
                { q: "Pemain yang bertugas menjaga gawang disebut...", options: ["Striker", "Gelandang", "Kiper"], a: 2 ,materi: "Kiper atau penjaga gawang (goalkeeper) adalah satu-satunya pemain yang diperbolehkan menyentuh bola dengan tangan di dalam area penalti timnya sendiri. Jawabannya adalah Kiper." },
                { q: "Teknik menggiring bola dalam permainan sepak bola disebut...", options: ["Dribbling", "Passing", "Heading"], a: 0 ,materi: "Dribbling dilakukan dengan menendang bola secara terputus-putus sambil berlari untuk membawa bola melewati lawan atau mencari ruang kosong. Jawabannya adalah Dribbling." },
                { q: "Berapa lama waktu normal pertandingan sepak bola?", options: ["60 menit", "90 menit", "120 menit"], a: 1 ,materi: "Pertandingan sepak bola standar dimainkan dalam dua babak yang masing-masing berdurasi 45 menit dengan waktu istirahat 15 menit di antaranya. Jawabannya adalah 90 menit." },
                { q: "Induk organisasi sepak bola internasional adalah...", options: ["FIVB", "FIFA", "FIBA"], a: 1 ,materi: "Federation Internationale de Football Association (FIFA) adalah badan pengendali sepak bola dunia yang menyelenggarakan Piala Dunia. Jawabannya adalah FIFA." },
                { q: "Teknik memainkan bola menggunakan kepala disebut...", options: ["Heading", "Dribbling", "Tackling"], a: 0 , materi: "Heading atau menyundul bola dilakukan menggunakan dahi untuk mengoper, menghalau serangan lawan, maupun mencetak gol dari bola lambung. Jawabannya adalah Heading." },
                { q: "Berapa ukuran tinggi gawang sepak bola standar?", options: ["2,44 meter", "2,24 meter", "2,50 meter"], a: 0 , materi: "Menurut aturan resmi FIFA, gawang sepak bola memiliki ukuran tinggi 2,44 meter (8 kaki) dan lebar 7,32 meter (24 kaki). Jawabannya adalah 2,44 meter." },
                { q: "Teknik menghentikan atau mengontrol bola yang datang ke arah pemain disebut...", options: ["Controlling / Stopping", "Shooting", "Clearing"], a: 0,materi: "Controlling bertujuan meredam laju bola agar tetap berada dalam penguasaan pemain menggunakan kaki, paha, atau dada. Jawabannya adalah Controlling / Stopping." },
                { q: "Lemparan ke dalam dilakukan apabila bola keluar melewati...", options: ["Garis samping lapangan", "Garis gawang", "Garis tengah lapangan"], a: 0,materi: "Throw-in atau lemparan ke dalam diberikan kepada tim lawan dari pemain yang terakhir menyentuh bola sebelum melewati garis tepi lapangan. Jawabannya adalah Garis samping lapangan." },
                { q: "Tendangan sudut (corner kick) diberikan apabila bola keluar melewati garis gawang setelah terakhir disentuh oleh...", options: ["Pemain bertahan", "Pemain penyerang", "Wasit pertandingan"], a: 0,materi: "Jika bola keluar melewati garis belakang lapangan dan sentuhan terakhir berasal dari pemain tim yang bertahan, tim penyerang mendapat tendangan sudut. Jawabannya adalah Pemain bertahan." },
                { q: "Kartu yang diberikan wasit sebagai tanda pemain harus keluar lapangan karena pelanggaran berat adalah...", options: ["Kartu merah", "Kartu kuning", "Kartu hijau"], a: 0,materi: "Kartu merah berarti pengusiran langsung dari pertandingan (sent off), baik akibat pelanggaran fatal maupun akumulasi dua kartu kuning. Jawabannya adalah Kartu merah." },
                { q: "Tendangan penalti diberikan jika pemain bertahan melakukan pelanggaran di dalam...", options: ["Kotak penalti sendiri", "Lingkaran tengah lapangan", "Area sudut lapangan"], a: 0, materi: "Pelanggaran langsung (direct free kick) yang dilakukan tim bertahan di dalam kotak 16 meter mereka sendiri berbuah tendangan penalti dari titik 11 meter. Jawabannya adalah Kotak penalti sendiri." },
        
            ],
            "bola basket": [
                { q: "Induk organisasi bola basket di Indonesia adalah...", options: ["PERBASI", "PBVSI", "PBSI"], a: 0, materi: "Persatuan Bola Basket Seluruh Indonesia (PERBASI) didirikan pada 23 Oktober 1951 untuk menaungi olahraga bola basket di Indonesia. Jawabannya adalah PERBASI." },
                { q: "Jumlah pemain bola basket setiap tim yang bermain di lapangan adalah...", options: ["5 orang", "6 orang", "7 orang"], a: 0, materi: "Dalam pertandingan bola basket resmi, masing-masing regu menurunkan 5 pemain inti di lapangan dengan pergantian pemain yang tidak terbatas. Jawabannya adalah 5 orang." },
                { q: "Teknik mengoper bola setinggi dada dengan kedua tangan dalam bola basket disebut...", options: ["Chest pass", "Bounce pass", "Overhead pass"], a: 0, materi: "Chest pass dilakukan dengan mendorong bola lurus dari depan dada menuju dada rekan setim untuk operan jarak dekat dan cepat. Jawabannya adalah Chest pass." },
                { q: "Teknik mengoper bola dengan cara memantulkannya terlebih dahulu ke lantai disebut...", options: ["Bounce pass", "Chest pass", "Baseball pass"], a: 0, materi: "Bounce pass efektif digunakan untuk menghindari jangkauan tangan pemain bertahan lawan yang bertubuh tinggi. Jawabannya adalah Bounce pass." },
                { q: "Tembakan melayang ke arah ring yang diawali dua langkah lari dan lompatan disebut...", options: ["Lay-up shoot", "Jump shoot", "Free throw"], a: 0, materi: "Lay-up merupakan tembakan jarak dekat yang dilakukan dengan melangkah dua kali lalu melompat untuk meletakkan atau memantulkan bola ke papan ring. Jawabannya adalah Lay-up shoot." },
                { q: "Gerakan berputar ke segala arah dengan bertumpu pada satu kaki sebagai poros sambil memegang bola basket disebut...", options: ["Pivot", "Dribbling", "Rebound"], a: 0, materi: "Pivot bertujuan melindungi bola dari rebutan lawan sekaligus mencari ruang terbuka untuk mengoper atau menembak. Jawabannya adalah Pivot." },
                { q: "Organisasi induk bola basket internasional adalah...", options: ["FIBA", "FIFA", "BWF"], a: 0, materi: "Federation Internationale de Basketball (FIBA) adalah badan pengatur olahraga bola basket tingkat dunia. Jawabannya adalah FIBA." },
                { q: "Tembakan yang berhasil masuk dari luar garis lengkung tiga angka bernilai...", options: ["3 poin", "2 poin", "1 poin"], a: 0, materi: "Tembakan dari luar garis three-point menghasilkan nilai tertinggi dalam satu kali tembakan yaitu 3 poin. Jawabannya adalah 3 poin." },
                { q: "Teknik menangkap bola pantul yang gagal masuk ke dalam ring basket disebut...", options: ["Rebound", "Blocking", "Stealing"], a: 0, materi: "Rebound terbagi menjadi offensive rebound (oleh tim penyerang) dan defensive rebound (oleh tim bertahan) untuk menguasai bola kembali. Jawabannya adalah Rebound." },
                { q: "Dalam permainan bola basket, menggiring bola dilakukan dengan cara...", options: ["Memantulkan bola ke lantai dengan satu tangan", "Memantulkan bola dengan dua tangan bersamaan", "Membawa bola sambil berlari tanpa memantulkannya"], a: 0, materi: "Dribbling hanya boleh dilakukan menggunakan satu tangan secara bergantian atau tetap, karena memantulkan dengan dua tangan sekaligus termasuk pelanggaran double dribble. Jawabannya adalah Memantulkan bola ke lantai dengan satu tangan." },
                { q: "Tembakan bebas yang diberikan wasit akibat pelanggaran lawan di garis free throw bernilai...", options: ["1 poin", "2 poin", "3 poin"], a: 0, materi: "Setiap bola yang masuk dari tembakan hukuman (free throw) tanpa halangan pemain lawan bernilai 1 angka. Jawabannya adalah 1 poin." },
                { q: "Pertandingan bola basket resmi menurut aturan FIBA dimainkan dalam berapa kuarter?", options: ["4 kuarter (4 x 10 menit)", "2 babak (2 x 45 menit)", "3 set (3 x 15 menit)"], a: 0, materi: "Pertandingan standar FIBA terdiri atas 4 kuarter dengan durasi waktu bersih masing-masing kuarter selama 10 menit. Jawabannya adalah 4 kuarter (4 x 10 menit)." },
                { q: "Teknik mengoper bola dari atas kepala dengan kedua tangan disebut...", options: ["Overhead pass", "Chest pass", "Underhand pass"], a: 0, materi: "Overhead pass berguna untuk mengoper bola melewati atas kepala pemain bertahan lawan pada jarak menengah hingga jauh. Jawabannya adalah Overhead pass." },
                { q: "Pelanggaran membawa bola lebih dari dua langkah tanpa memantulkannya ke lantai disebut...", options: ["Travelling / Walking", "Foul", "Back ball"], a: 0, materi: "Pemain yang memegang bola tidak diperbolehkan melangkah lebih dari dua langkah tanpa melakukan dribble. Jawabannya adalah Travelling / Walking." },
                { q: "Lemparan bola ke atas oleh wasit di lingkaran tengah lapangan untuk memulai pertandingan bola basket disebut...", options: ["Jump ball", "Kick-off", "Throw-in"], a: 0, materi: "Jump ball dilakukan antara dua pemain dari masing-masing tim yang melompat untuk menepis bola ke arah rekan setimnya. Jawabannya adalah Jump ball." }
            ],
            "atletik & kebugaran": [
                { q: "Cabang olahraga yang sering dijuluki sebagai ibu dari segala cabang olahraga (Mother of Sport) adalah...", options: ["Atletik", "Senam", "Renang"], a: 0, materi: "Atletik mencakup gerakan dasar alami manusia seperti jalan, lari, lompat, dan lempar yang menjadi dasar bagi cabang olahraga lainnya. Jawabannya adalah Atletik." },
                { q: "Jenis start yang digunakan dalam perlombaan lari jarak pendek (sprint) 100 meter adalah...", options: ["Start jongkok (Crouch start)", "Start berdiri (Standing start)", "Start melayang (Flying start)"], a: 0, materi: "Start jongkok memberikan daya dorong awal yang maksimal dari balok start agar pelari cepat mencapai kecepatan puncak. Jawabannya adalah Start jongkok (Crouch start)." },
                { q: "Induk organisasi cabang olahraga atletik di Indonesia adalah...", options: ["PASI", "PBSI", "PRSI"], a: 0, materi: "Persatuan Atletik Seluruh Indonesia (PASI) adalah organisasi nasional yang membina nomor-nomor jalan, lari, lompat, dan lempar. Jawabannya adalah PASI." },
                { q: "Dalam perlombaan lari estafet 4 x 100 meter, pelari pertama menggunakan jenis start...", options: ["Start jongkok", "Start melayang", "Start berdiri"], a: 0, materi: "Pelari pertama memulai lomba dari keadaan diam menggunakan start jongkok, sedangkan pelari kedua hingga keempat menggunakan start melayang saat menerima tongkat. Jawabannya adalah Start jongkok." },
                { q: "Urutan tahapan gerak yang benar dalam nomor lompat jauh adalah...", options: ["Awalan, tolakan, melayang di udara, mendarat", "Tolakan, awalan, mendarat, melayang", "Melayang, awalan, tolakan, mendarat"], a: 0, materi: "Keempat fase tersebut harus dilakukan berurutan dengan tolakan menggunakan satu kaki terkuat pada papan tumpuan serta mendarat dengan kedua kaki bersamaan di bak pasir. Jawabannya adalah Awalan, tolakan, melayang di udara, mendarat." },
                { q: "Kemampuan sendi dan otot untuk bergerak dalam ruang gerak yang seluas-luasnya disebut...", options: ["Kelenturan (Flexibility)", "Kekuatan (Strength)", "Daya tahan (Endurance)"], a: 0, materi: "Kelenturan yang baik membantu mencegah cedera otot dan sendi saat melakukan gerakan olahraga yang dinamis. Jawabannya adalah Kelenturan (Flexibility)." },
                { q: "Latihan fisik berupa gerakan push-up bertujuan utama untuk melatih kekuatan otot...", options: ["Lengan, bahu, dan dada", "Perut dan pinggang", "Betis dan paha"], a: 0, materi: "Push-up memanfaatkan berat badan sendiri untuk meningkatkan kekuatan dan daya tahan otot tubuh bagian atas. Jawabannya adalah Lengan, bahu, dan dada." },
                { q: "Latihan sit-up bermanfaat utama untuk melatih kekuatan otot bagian...", options: ["Perut", "Punggung bawah", "Lengan atas"], a: 0, materi: "Gerakan mengangkat tubuh bagian atas dari posisi berbaring secara berulang melatih otot dinding perut (abdominal). Jawabannya adalah Perut." },
                { q: "Kemampuan seseorang untuk mengubah arah gerak tubuh dengan cepat dan tepat tanpa kehilangan keseimbangan disebut...", options: ["Kelincahan (Agility)", "Kecepatan (Speed)", "Keseimbangan (Balance)"], a: 0, materi: "Kelincahan sangat dibutuhkan dalam olahraga permainan dan dapat dilatih melalui lari bolak-balik (shuttle run) atau lari zig-zag. Jawabannya adalah Kelincahan (Agility)." },
                { q: "Nomor lari jarak jauh yang menempuh jarak 42,195 kilometer disebut lari...", options: ["Maraton", "Sprint", "Halang rintang"], a: 0, materi: "Lari maraton merupakan nomor jalan raya jarak jauh paling bergengsi dalam cabang atletik yang menguji daya tahan kardiovaskular. Jawabannya adalah Maraton." },
                { q: "Aktivitas ringan yang dilakukan setelah selesai berolahraga inti untuk menurunkan denyut jantung secara bertahap disebut...", options: ["Pendinginan (Cooling down)", "Pemanasan (Warming up)", "Latihan beban"], a: 0, materi: "Pendinginan membantu mengembalikan suhu tubuh dan detak jantung ke kondisi normal serta mengurangi rasa pegal pada otot setelah latihan. Jawabannya adalah Pendinginan (Cooling down)." },
                { q: "Perbedaan utama antara jalan cepat dan lari terletak pada...", options: ["Pada jalan cepat salah satu kaki selalu menyentuh tanah", "Pada jalan cepat kedua kaki melayang di udara", "Jalan cepat dilakukan sambil melompat"], a: 0, materi: "Dalam aturan jalan cepat, tidak boleh terjadi momen kedua kaki melayang bersamaan (loss of contact) dan kaki penopang harus lurus saat menyentuh tanah. Jawabannya adalah Pada jalan cepat salah satu kaki selalu menyentuh tanah." },
                { q: "Bentuk latihan lari bolak-balik memindahkan benda dari satu titik ke titik lain disebut...", options: ["Shuttle run", "Jogging", "Vertical jump"], a: 0, materi: "Shuttle run merupakan tes dan latihan standar untuk mengukur tingkat kelincahan serta akselerasi gerak seseorang. Jawabannya adalah Shuttle run." },
                { q: "Nomor cabang atletik yang dilakukan dengan cara menolakkan peluru logam berat dari bahu menggunakan satu tangan disebut...", options: ["Tolak peluru", "Lempar cakram", "Lempar lembing"], a: 0, materi: "Tolak peluru menggunakan teknik mendorong/menolak peluru dari pangkal leher, bukan melemparnya seperti bola. Jawabannya adalah Tolak peluru." },
                { q: "Kemampuan jantung dan paru-paru menyuplai oksigen ke seluruh tubuh selama melakukan aktivitas fisik dalam waktu lama disebut...", options: ["Daya tahan kardiorespirasi", "Kelenturan otot", "Kecepatan reaksi"], a: 0, materi: "Daya tahan jantung dan paru-paru dapat ditingkatkan melalui latihan aerobik teratur seperti lari jarak menengah, bersepeda, dan berenang. Jawabannya adalah Daya tahan kardiorespirasi." }
            ]

        }
    },
    "Bahasa_Indonesia": {
        name: "Bahasa Indonesia",
        subCategories: {
            "Teks Prosedur": [
                { q: "Bagian awal dalam struktur teks prosedur berisi tentang...", options: ["Tujuan / Pengantar", "Langkah-langkah", "Penutup"], a: 0 ,materi: "Bagian awal teks prosedur menjelaskan hasil akhir yang akan dicapai setelah mengikuti seluruh panduan. Jawabannya adalah Tujuan / Pengantar. "},
                { q: "Kata yang berisi perintah dalam teks prosedur disebut kata...", options: ["Imperatif", "Nomina", "Adjektiva"], a: 0 ,materi: "Kata kerja yang dibentuk menggunakan akhiran -kan, -i, atau partikel -lah untuk memberikan perintah atau larangan disebut kata kerja perintah. Jawabannya adalah Imperatif."},
                { q: "Bagian akhir dari teks prosedur biasanya berisi...", options: ["Kesimpulan / Penutup", "Alat dan Bahan", "Tujuan"], a: 0 , materi: "Bagian akhir pada teks prosedur bersifat opsional dan biasanya berisi ucapan selamat mencoba atau penekanan ulang manfaat kegiatan. Jawabannya adalah Kesimpulan / Penutup."},
                { q: "Contoh kalimat imperatif adalah...", options: ["Masukkan air ke dalam gelas!", "Ibu memasak di dapur.", "Di mana letak buku itu?"], a: 0 ,materi: "Kalimat imperatif berfungsi untuk memerintah atau meminta seseorang melakukan sesuatu dan biasanya diakhiri tanda seru. Jawabannya adalah Masukkan air ke dalam gelas!."},
                { q: "Teks prosedur bertujuan untuk memberikan...", options: ["Panduan cara melakukan sesuatu", "Cerita khayalan", "Laporan kejadian"], a: 0 ,materi: "Fungsi utama teks prosedur adalah membantu pembaca memahami urutan kegiatan agar hasil yang dicapai tepat dan aman. Jawabannya adalah Panduan cara melakukan sesuatu."},
                { q: "Konjungsi penurutan waktu yang sering digunakan adalah...", options: ["Kemudian, lalu, setelah itu", "Tetapi, namun", "Karena, sebab"], a: 0 ,materi: "Kata penghubung temporal digunakan untuk mengurutkan tahapan kegiatan dari awal hingga akhir secara kronologis. Jawabannya adalah Kemudian, lalu, setelah itu."},
                { q: "Bagian tengah teks prosedur memuat...", options: ["Langkah-langkah kerja", "Judul teks", "Biodata penulis"], a: 0 ,materi: "Inti dari teks prosedur terletak pada bagian tengah yang menjabarkan tahapan kerja secara berurutan dan tidak boleh dibolak-balik. Jawabannya adalah Langkah-langkah kerja."},
                { q: "Kata 'potonglah' dan 'aduklah' termasuk jenis kata...", options: ["Verba / Perintah", "Nomina", "Pronomina"], a: 0 , materi: "Kata dasar 'potong' dan 'aduk' yang mendapat partikel -lah berubah fungsi menjadi kata kerja yang menyatakan tindakan perintah. Jawabannya adalah Verba / Perintah."},
                { q: "Ciri kebahasaan teks prosedur menggunakan kalimat...", options: ["Perintah (Imperatif)", "Tanya (Interogatif)", "Berita (Deklaratif)"], a: 0 ,materi: "Teks prosedur banyak memakai kalimat yang menginstruksikan pembaca untuk melakukan tindakan fisik secara langsung. Jawabannya adalah Perintah (Imperatif)."},
                { q: "Resep masakan merupakan salah satu contoh bentuk dari...", options: ["Teks Prosedur", "Teks Narasi", "Teks Deskripsi"], a: 0 ,materi: "Resep masakan menyajikan tujuan, daftar bahan, dan urutan langkah memasak yang terstruktur dengan jelas. Jawabannya adalah Prosedur."},
                { q: "Bagian yang mencantumkan takaran dan perlengkapan sebelum memulai langkah kerja disebut...", options: ["Alat dan bahan", "Tujuan", "Penegasan ulang", "Abstraksi"], a: 0, materi: "Pada teks prosedur membuat sesuatu, terdapat bagian khusus yang merinci perlengkapan dan takaran yang dibutuhkan. Jawabannya adalah Alat dan bahan." },
                { q: "Teks prosedur yang berisi langkah-langkah rumit dan terdiri dari banyak sub-langkah disebut teks prosedur...", options: ["Kompleks", "Sederhana", "Protokol", "Singkat"], a: 0, materi: "Jenis teks prosedur ini memuat banyak tahapan dan sub-tahapan yang saling berkaitan, misalnya prosedur pembuatan KTP atau SIM. Jawabannya adalah Kompleks." },
                { q: "Teks prosedur yang langkah-langkahnya boleh diubah urutannya asalkan tujuan akhirnya tetap tercapai disebut teks prosedur...", options: ["Protokol", "Kompleks", "Sederhana", "Imperatif"], a: 0, materi: "Teks prosedur ini memiliki langkah kerja yang fleksibel dan tidak terlalu ketat urutannya, misalnya cara memasak mi instan. Jawabannya adalah Protokol." },
                { q: "Kata bilangan yang menunjukkan urutan seperti 'pertama', 'kedua', dan 'ketiga' disebut...", options: ["Numeralia", "Adverbia", "Preposisi", "Interjeksi"], a: 0, materi: "Kata bilangan dipakai dalam teks prosedur untuk menandai urutan langkah secara jelas maupun menyebutkan jumlah takaran bahan. Jawabannya adalah Numeralia." },
                { q: "Keterangan yang menjelaskan cara melakukan suatu tindakan, seperti 'dengan perlahan' atau 'secara merata', disebut...", options: ["Adverbia cara", "Konjungsi syarat", "Verba tingkah laku", "Kalimat persuasif"], a: 0, materi: "Kata keterangan cara digunakan dalam teks prosedur untuk memperjelas bagaimana suatu langkah harus dikerjakan agar hasilnya maksimal. Jawabannya adalah Adverbia cara." }
            ],
            "Teks Laporan Hasil Observasi": [
                { q: "Teks laporan hasil observasi berisi penjabaran umum mengenai...", options: ["Objek berdasarkan fakta", "Khayalan penulis", "Opini pribadi"], a: 0 ,materi: "Teks laporan hasil observasi disusun berdasarkan pengamatan langsung terhadap suatu objek nyata tanpa rekayasa. Jawabannya adalah Objek berdasarkan fakta."},
                { q: "Struktur isi teks laporan hasil observasi terdiri atas...", options: ["Pernyataan umum dan anggota yang dilaporkan", "Tujuan dan penutup", "Orientasi dan krisis"], a: 0 ,materi: "Struktur inti teks ini diawali dengan klasifikasi umum lalu diikuti dengan perincian bagian atau aspek yang diamati. Jawabannya adalah Pernyataan umum dan anggota yang dilaporkan."},
                { q: "Ciri utama dari teks laporan hasil observasi adalah bersifat...", options: ["Objektif dan faktual", "Subjektif dan imajinatif", "Persuasif dan menghibur"], a: 0 ,materi: "Laporan hasil observasi harus disampaikan apa adanya sesuai data pengamatan di lapangan tanpa dipengaruhi perasaan pribadi. Jawabannya adalah Objektif dan faktual."},
                { q: "Bagian awal atau pembuka dalam teks laporan hasil observasi disebut...", options: ["Pernyataan umum / klasifikasi", "Deskripsi bagian", "Kesimpulan"], a: 0 , materi: "Bagian pembuka berfungsi memperkenalkan objek yang diamati beserta pengertian atau pengelompokannya secara garis besar. Jawabannya adalah Pernyataan umum / klasifikasi."},
                { q: "Bagian yang merinci isi atau aspek-aspek dari objek yang diamati dinamakan...", options: ["Deskripsi bagian", "Abstraksi", "Koda"], a: 0 ,materi: "Setelah klasifikasi umum, penulis menjabarkan ciri fisik, perilaku, habitat, atau rincian spesifik lainnya dari objek tersebut. Jawabannya adalah Deskripsi bagian."},
                { q: "Kata kerja yang sering digunakan dalam teks laporan hasil observasi adalah...", options: ["Verba penghubung (adalah, merupakan)", "Kata sifat ekstrem", "Kata tanya"], a: 0 ,materi: "Verba relasional atau kata kerja penghubung sering dipakai pada bagian definisi untuk menjelaskan pengertian suatu objek. Jawabannya adalah Verba penghubung (adalah, merupakan)."},
                { q: "Tujuan utama penulisan teks laporan hasil observasi adalah...", options: ["Memberikan informasi secara objektif", "Membujuk pembaca", "Menyampaikan cerita fiksi"], a: 0 ,materi: "Teks ini bertujuan menyampaikan pengetahuan atau fakta hasil pengamatan kepada pembaca secara sistematis dan akurat. Jawabannya adalah Memberikan informasi secara objektif."},
                { q: "Objek yang diamati dalam teks laporan hasil observasi harus bersifat...", options: ["Nyata / ada di dunia nyata", "Gaib / abstrak", "Rekayasa"], a: 0 ,materi: "Karena berbasis penelitian dan pengamatan indrawi, objek observasi wajib memiliki wujud nyata dan dapat dibuktikan kebenarannya. Jawabannya adalah Nyata / ada di dunia nyata."},
                { q: "Manakah yang merupakan contoh judul teks laporan hasil observasi?", options: ["Kehidupan Singa di Padang Rumput", "Kisah Kancil dan Buaya", "Liburanku yang Menyenangkan"], a: 0 ,materi: "Judul laporan hasil observasi bersifat informatif, netral, dan merujuk langsung pada objek faktual yang diteliti. Jawabannya adalah Kehidupan Singa di Padang Rumput."},
                { q: "Simpulan dalam teks laporan hasil observasi biasanya terletak di bagian...", options: ["Akhir teks", "Awal teks", "Tengah teks"], a: 0 ,materi: "Bagian penutup atau simpulan diletakkan di akhir tulisan untuk merangkum inti pengamatan atau manfaat dari objek yang dibahas. Jawabannya adalah Akhir teks."},
                { q: "Bagian yang menjelaskan kegunaan atau kelebihan dari objek yang diamati disebut...", options: ["Deskripsi manfaat", "Pernyataan umum", "Orientasi"], a: 0, materi: "Pada bagian akhir sebelum simpulan, penulis sering memaparkan fungsi atau manfaat objek tersebut bagi manusia maupun lingkungan. Jawabannya adalah Deskripsi manfaat."},
                { q: "Informasi dalam teks laporan hasil observasi didapatkan melalui kegiatan...", options: ["Pengamatan langsung dan pencatatan", "Berimajinasi di kamar", "Wawancara tokoh fiksi"], a: 0, materi: "Data yang akurat dalam laporan observasi hanya dapat diperoleh dengan cara mengamati objek secara langsung dan mencatat faktanya. Jawabannya adalah Pengamatan langsung dan pencatatan." },
                { q: "Kalimat yang berisi penjelasan pengertian suatu objek disebut kalimat...", options: ["Definisi", "Imperatif", "Interogatif"], a: 0, materi: "Kalimat definisi digunakan untuk memberikan batasan makna terhadap suatu istilah atau objek menggunakan kata 'adalah' atau 'ialah'. Jawabannya adalah Definisi."},
                { q: "Teks laporan hasil observasi disajikan secara sistematis, artinya...", options: ["Disusun secara urut dan teratur", "Ditulis secara acak", "Menggunakan bahasa gaul"], a: 0, materi: "Penyajian yang sistematis mengikuti urutan struktur dari umum ke khusus sehingga informasi mudah dipahami oleh pembaca. Jawabannya adalah Disusun secara urut dan teratur."},
                { q: "Bahasa yang digunakan dalam penulisan teks laporan hasil observasi adalah bahasa...", options: ["Baku dan ilmiah", "Santai dan puitis", "Kiasan dan bermakna ganda"], a: 0, materi: "Sebagai tulisan faktual yang bersifat informatif, laporan hasil observasi wajib menggunakan bahasa Indonesia yang baku dan lugas. Jawabannya adalah Baku dan ilmiah."}
            ],
            "Teks Ceramah": [
                { q: "Ceramah adalah pidato yang bertujuan untuk...", options: ["Memberikan nasihat dan petunjuk", "Menghibur penonton dengan komedi", "Berdebat dengan pendengar"], a: 0 ,materi: "Ceramah merupakan kegiatan berbicara di depan umum yang berfokus pada penyampaian wawasan, nilai kebaikan, dan nasihat kepada pendengar. Jawabannya adalah Memberikan nasihat dan petunjuk."},
                { q: "Struktur teks ceramah yang benar adalah...", options: ["Pendahuluan, isi, penutup", "Abstraksi, orientasi, krisis", "Tujuan, langkah-langkah, penutup"], a: 0 ,materi: "Secara umum, sistematika penyusunan teks ceramah terbagi menjadi tiga bagian utama yang runtut dari pembuka hingga akhir. Jawabannya adalah Pendahuluan, isi, penutup."},
                { q: "Bagian pendahuluan dalam teks ceramah berisi...", options: ["Salam pembuka, ucapan syukur, dan pengantar", "Kesimpulan materi", "Argumen pendukung"], a: 0 ,materi: "Pendahuluan berfungsi membangun kedekatan dengan audiens sekaligus memperkenalkan topik yang akan dibahas secara singkat. Jawabannya adalah Salam pembuka, ucapan syukur, dan pengantar."},
                { q: "Bagian isi ceramah memuat tentang...", options: ["Materi utama atau gagasan yang disampaikan", "Biodata penceramah", "Daftar pustaka"], a: 0 ,materi: "Bagian isi merupakan inti ceramah yang memaparkan pokok pembahasan, argumen, serta contoh-contoh yang mendukung topik. Jawabannya adalah Materi utama atau gagasan yang disampaikan."},
                { q: "Penutup teks ceramah biasanya berisi...", options: ["Kesimpulan, permohonan maaf, dan salam penutup", "Pertanyaan dari audiens", "Cerita lucu"], a: 0 ,materi: "Bagian akhir ceramah digunakan untuk merangkum pesan utama, menyampaikan harapan, meminta maaf atas kekhilafan, dan mengakhiri pembicaraan. Jawabannya adalah Kesimpulan, permohonan maaf, dan salam penutup."},
                { q: "Sifat bahasa yang digunakan dalam ceramah umumnya adalah...", options: ["Persuasif dan komunikatif", "Kaku dan baku sepenuhnya", "Kasar dan provokatif"], a: 0 ,materi: "Bahasa dalam ceramah harus mudah dipahami oleh pendengar yang beragam sekaligus mampu menyentuh hati agar pesan tersampaikan dengan baik. Jawabannya adalah Persuasif dan komunikatif."},
                { q: "Orang yang menyampaikan ceramah di depan umum disebut...", options: ["Penceramah / Da'i", "Moderator", "Notulen"], a: 0 ,materi: "Individu yang bertindak sebagai pembicara utama untuk memberikan wejangan atau informasi kepada khalayak ramai memiliki sebutan khusus. Jawabannya adalah Penceramah / Da'i."},
                { q: "Metode ceramah di mana pembicara membaca naskah secara lengkap disebut...", options: ["Metode naskah / manuskrip", "Metode impromptu", "Metode memoriter"], a: 0 ,materi: "Metode manuskrip sering dipakai dalam acara resmi agar tidak ada kata atau informasi penting yang terlewat saat berbicara. Jawabannya adalah Metode naskah / manuskrip."},
                { q: "Metode ceramah tanpa persiapan yang mengandalkan pengalaman disebut...", options: ["Impromptu (serta-merta)", "Ekstemporan", "Memoriter"], a: 0 ,materi: "Metode impromptu dilakukan secara mendadak tanpa naskah maupun catatan sehingga sangat bergantung pada wawasan dan jam terbang pembicara. Jawabannya adalah Impromptu (serta-merta)."},
                { q: "Kalimat yang digunakan untuk meyakinkan pendengar dalam ceramah bersifat...", options: ["Persuasif / ajakan", "Interogatif", "Perintah keras"], a: 0 ,materi: "Penceramah kerap memakai kata-kata seperti 'hendaknya', 'marilah', atau 'sebaiknya' untuk mendorong pendengar melakukan kebaikan. Jawabannya adalah Persuasif / ajakan."},
                { q: "Metode ceramah yang dilakukan dengan membawa catatan kecil berisi garis besar materi disebut...", options: ["Ekstemporan", "Manuskrip", "Memoriter"], a: 0, materi: "Metode ekstemporan membantu penceramah tetap fokus pada alur materi tanpa harus terpaku membaca seluruh teks secara kaku. Jawabannya adalah Ekstemporan."},
                { q: "Metode ceramah dengan cara menghafalkan seluruh teks yang telah disiapkan sebelumnya disebut...", options: ["Memoriter / hafalan", "Impromptu", "Ekstemporan"], a: 0, materi: "Pada metode memoriter, pembicara menulis naskah secara utuh lalu menghafalkannya kata demi kata sebelum tampil di depan umum. Jawabannya adalah Memoriter / hafalan."},
                { q: "Kata ganti orang pertama tunggal yang sering digunakan penceramah untuk merujuk dirinya sendiri adalah...",options: ["Saya atau aku", "Mereka", "Kalian"], a: 0, materi: "Penggunaan kata ganti orang pertama menunjukkan sudut pandang penceramah yang berbicara langsung di hadapan audiens. Jawabannya adalah Saya atau aku."},
                { q: "Kata sapaan yang tepat untuk menyapa pendengar di awal ceramah adalah...", options: ["Hadirin sekalian", "Hei kamu", "Para pembaca"], a: 0, materi: "Kata sapaan yang santun berfungsi menghormati audiens yang hadir sekaligus menarik perhatian mereka sebelum materi dimulai. Jawabannya adalah Hadirin sekalian."},
                { q: "Unsur terpenting yang harus diperhatikan agar ceramah tidak menyinggung pendengar adalah...", options: ["Etika dan kesantunan berbahasa", "Kecepatan berbicara", "Volume suara yang sangat keras"], a: 0, materi: "Penyampaian pesan dan nasihat harus menjaga perasaan audiens dengan menghindari ujaran kebencian maupun kata-kata yang merendahkan. Jawabannya adalah Etika dan kesantunan berbahasa."}
            ],
            "Resensi": [
                { q: "Resensi adalah sebuah tulisan yang berisi tentang...", options: ["Ulasan atau penilaian sebuah karya", "Laporan penelitian ilmiah", "Panduan cara memasak"], a: 0 ,materi: "Resensi berasal dari bahasa Latin 'revidere' atau 'recensere' yang berarti menimbang, melihat kembali, atau menilai mutu suatu karya. Jawabannya adalah Ulasan atau penilaian sebuah karya."},
                { q: "Unsur utama yang diulas dalam resensi buku adalah...", options: ["Kelebihan dan kekurangan buku", "Harga dan jumlah halaman saja", "Biografi lengkap pengarang"], a: 0 , materi: "Inti dari kegiatan meresensi adalah menimbang kualitas karya dengan memaparkan sisi keunggulan sekaligus kelemahannya secara berimbang. Jawabannya adalah Kelebihan dan kekurangan buku."},
                { q: "Struktur teks resensi umumnya meliputi...", options: ["Identitas karya, orientasi, sinopsis, analisis, evaluasi", "Pendahuluan, isi, penutup singkat", "Tujuan, bahan, langkah-langkah"], a: 0 ,materi: "Teks resensi disusun secara sistematis mulai dari data fisik karya, pengenalan, ringkasan isi, paparan unsur karya, hingga penilaian akhir. Jawabannya adalah Identitas karya, orientasi, sinopsis, analisis, evaluasi."},
                { q: "Bagian identitas buku dalam resensi mencakup...", options: ["Judul, pengarang, penerbit, tahun terbit, tebal", "Nama toko buku tempat membeli", "Warna sampul buku"], a: 0 , materi: "Data bibliografi atau identitas dicantumkan di bagian awal resensi agar pembaca mengetahui informasi dasar dan detail penerbitan karya tersebut. Jawabannya adalah Judul, pengarang, penerbit, tahun terbit, tebal."},
                { q: "Sinopsis dalam resensi berfungsi untuk...", options: ["Memberikan ringkasan isi cerita atau buku", "Menjatuhkan karya penulis", "Menambah jumlah halaman resensi"], a: 0 ,materi: "Sinopsis menyajikan gambaran umum alur cerita atau garis besar isi buku tanpa membocorkan bagian akhir secara berlebihan. Jawabannya adalah Memberikan ringkasan isi cerita atau buku."},
                { q: "Tujuan utama penulis membuat resensi adalah...", options: ["Memberikan pertimbangan kualitas buku kepada pembaca", "Mencari keuntungan penjualan", "Membuat cerita baru"], a: 0 , materi: "Resensi menjadi panduan bagi calon pembaca atau penonton dalam menentukan apakah suatu karya layak untuk dinikmati atau dibeli. Jawabannya adalah Memberikan pertimbangan kualitas buku kepada pembaca."},
                { q: "Penilaian dalam resensi harus bersifat...", options: ["Objektif berdasarkan isi karya", "Subjektif suka atau tidak suka", "Penuh rekayasa"], a: 0 ,materi: "Penulis resensi atau resensator wajib menilai karya secara adil berdasarkan bukti nyata di dalam karya, bukan sekadar sentimen pribadi. Jawabannya adalah Objektif berdasarkan isi karya."},
                { q: "Bagian yang menunjukkan nilai lebih dari suatu karya disebut...", options: ["Kelebihan buku", "Kekurangan buku", "Kesimpulan"], a: 0 ,materi: "Pada bagian analisis dan evaluasi, penulis menonjolkan daya tarik, keunikan, atau manfaat yang menjadi keunggulan karya tersebut. Jawabannya adalah Kelebihan buku."},
                { q: "Resensi dapat diterapkan pada karya berupa...", options: ["Buku, film, drama, dan musik", "Hanya buku pelajaran sekolah", "Catatan harian pribadi"], a: 0 , materi: "Objek resensi tidak terbatas pada karya tulis fiksi maupun nonfiksi, tetapi juga mencakup berbagai bentuk karya seni pertunjukan dan audio visual. Jawabannya adalah Buku, film, drama, dan musik."},
                { q: "Bahasa yang digunakan dalam menulis resensi harus bersifat...", options: ["Komunikatif dan informatif", "Sangat rumit", "Puitis berlebihan"], a: 0 ,materi: "Ulasan resensi ditujukan untuk khalayak luas sehingga bahasanya perlu jelas, lugas, dan mudah dipahami agar informasi penilaian tersampaikan. Jawabannya adalah Komunikatif dan informatif."},
                { q: "Orang yang menulis ulasan atau penilaian terhadap suatu karya disebut...", options: ["Resensator", "Narator", "Editor"], a: 0 ,materi: "Istilah khusus yang merujuk pada penulis atau pengulas dalam kegiatan meresensi sebuah buku maupun film adalah peresensi. Jawabannya adalah Resensator."},
                { q: "Bagian orientasi dalam teks resensi berisi tentang...", options: ["Pengenalan karya dan penghargaan yang pernah diraih", "Daftar bab dalam buku", "Kritik tajam terhadap penerbit"], a: 0 ,materi: "Orientasi berfungsi membuka ulasan dengan memperkenalkan latar belakang karya, reputasi pengarang, atau prestasi yang diraih karya tersebut. Jawabannya adalah Pengenalan karya dan penghargaan yang pernah diraih."},
                { q: "Bagian penutup resensi biasanya berisi rekomendasi yang ditujukan kepada...", options: ["Calon pembaca atau sasaran audiens", "Pencetak buku saja", "Tokoh dalam cerita"], a: 0 ,materi: "Di akhir resensi, penulis biasanya menyimpulkan kelayakan karya serta menyebutkan kelompok pembaca yang paling cocok menikmati karya tersebut. Jawabannya adalah Calon pembaca atau sasaran audiens."},
                { q: "Salah satu hal yang termasuk kekurangan buku nonfiksi dalam resensi adalah...", options: ["Banyak istilah asing tanpa penjelasan", "Alur cerita terlalu menegangkan", "Tokoh utama kurang menarik"], a: 0 ,materi: "Buku nonfiksi dinilai dari kejelasan penyampaian informasi dan sistematika penulisan, sehingga penggunaan istilah sulit tanpa glosarium menjadi kelemahan. Jawabannya adalah Banyak istilah asing tanpa penjelasan."},
                { q: "Langkah pertama yang harus dilakukan sebelum menulis resensi buku adalah...", options: ["Membaca dan memahami isi buku secara keseluruhan", "Langsung menulis kesimpulan", "Menyalin sinopsis di sampul belakang"], a: 0 ,materi: "Penilaian yang akurat dan objektif hanya dapat disusun setelah peresensi membaca tuntas dan mencatat poin-poin penting dari buku tersebut. Jawabannya adalah Membaca dan memahami isi buku secara keseluruhan."}
            ],
            "Teks Negosiasi": [
                { q: "Teks negosiasi adalah bentuk interaksi sosial yang bertujuan untuk...", options: ["Mencapai kesepakatan bersama", "Menimbulkan perdebatan", "Memaksa kehendak sebelah pihak"], a: 0 , materi: "Negosiasi dilakukan oleh dua pihak atau lebih yang memiliki kepentingan berbeda guna menemukan jalan tengah yang menguntungkan semua pihak. Jawabannya adalah Mencapai kesepakatan bersama."},
                { q: "Struktur teks negosiasi yang lazim dalam jual beli adalah...", options: ["Orientasi, pengajuan, penawaran, persetujuan, penutup", "Abstraksi, orientasi, krisis", "Tujuan, langkah-langkah, penutup"], a: 0 , materi: "Alur percakapan negosiasi dalam transaksi bisnis atau jual beli tersusun secara runtut dari pembukaan hingga tercapainya kesepakatan dan salam akhir. Jawabannya adalah Orientasi, pengajuan, penawaran, persetujuan, penutup."},
                { q: "Bagian awal yang berisi salam dan pembuka percakapan negosiasi disebut...", options: ["Orientasi", "Persetujuan", "Penutup"], a: 0 ,materi: "Orientasi menjadi tahap perkenalan atau basa-basi awal untuk mencairkan suasana sebelum masuk ke pokok pembicaraan. Jawabannya adalah Orientasi."},
                { q: "Bagian di mana pembeli menyampaikan permintaan barang atau jasa dinamakan...", options: ["Pengajuan", "Penawaran", "Krisis"], a: 0 ,materi: "Pada tahap pengajuan, salah satu pihak mulai mengutarakan maksud, kebutuhan, atau harga awal yang diinginkan kepada pihak lawan. Jawabannya adalah Pengajuan."},
                { q: "Proses tawar-menawar harga antara kedua belah pihak terjadi pada bagian...", options: ["Penawaran", "Persetujuan", "Orientasi"], a: 0 ,materi: "Tahap penawaran merupakan inti dari negosiasi, di mana masing-masing pihak saling mengajukan argumen dan kompromi hingga menemukan titik temu. Jawabannya adalah Penawaran."},
                { q: "Ciri kebahasaan dalam teks negosiasi ditandai dengan adanya...", options: ["Bahasa persuasif dan kesepakatan", "Kalimat perintah mutlak", "Kata-kata sarkasme"], a: 0 ,materi: "Negosiator menggunakan kalimat yang halus, membujuk, dan menunjukkan kesediaan berkompromi agar pihak lain bersedia menerima tawaran. Jawabannya adalah Bahasa persuasif dan kesepakatan."},
                { q: "Hasil akhir dari sebuah teks negosiasi yang sukses adalah...", options: ["Kesepakatan / mufakat", "Perpecahan", "Pembatalan transaksi"], a: 0 ,materi: "Keberhasilan negosiasi ditandai dengan tercapainya solusi menang-menang (win-win solution) yang disetujui secara sadar oleh kedua belah pihak. Jawabannya adalah Kesepakatan / mufakat."},
                { q: "Pihak yang melakukan negosiasi hendaknya bersikap...", options: ["Santun dan tidak merugikan pihak lain", "Egois", "Acuh tak acuh"], a: 0 ,materi: "Sikap saling menghargai dan bertutur kata sopan sangat diperlukan agar komunikasi berjalan lancar tanpa memicu konflik. Jawabannya adalah Santun dan tidak merugikan pihak lain."},
                { q: "Contoh nyata penerapan teks negosiasi dalam kehidupan sehari-hari adalah...", options: ["Tawar-menawar di pasar tradisional", "Membaca buku cerita di kamar", "Menonton bioskop sendiri"], a: 0 , materi: "Kegiatan transaksi jual beli di pasar melibatkan interaksi langsung antara penjual dan pembeli untuk menyepakati harga suatu barang. Jawabannya adalah Tawar-menawar di pasar tradisional."},
                { q: "Bagian penutup dalam teks negosiasi biasanya berisi...", options: ["Ucapan terima kasih dan salam", "Rangkuman materi pelajaran", "Biodata negosiator"], a: 0 ,materi: "Setelah kesepakatan tercapai dan transaksi selesai, percakapan diakhiri dengan ungkapan apresiasi dan salam perpisahan yang ramah. Jawabannya adalah Ucapan terima kasih dan salam."},
                { q: "Tahap ketika kedua belah pihak menyatakan sepakat atas hasil tawar-menawar disebut...", options: ["Persetujuan", "Pengajuan", "Orientasi"], a: 0 ,materi: "Bagian persetujuan menandai berakhirnya proses tawar-menawar karena kedua pihak telah menerima syarat atau harga yang disepakati bersama. Jawabannya adalah Persetujuan."},
                { q: "Pasangan tuturan yang sering muncul dalam dialog negosiasi adalah...", options: ["Menawarkan dan menerima/menolak tawaran", "Menyuruh dan membentak", "Mengejek dan membalas ejekan"], a: 0 ,materi: "Dialog negosiasi bersifat interaktif dua arah sehingga selalu memuat aksi dan reaksi berupa pengajuan tawaran serta tanggapan dari lawan bicara. Jawabannya adalah Menawarkan dan menerima/menolak tawaran."},
                { q: "Berikut ini yang merupakan contoh kalimat persuasif dalam negosiasi adalah...", options: ["Boleh kurang sedikit, Bu? Nanti saya beli dua.", "Pokoknya harus segini harganya!", "Kalau tidak mau ya sudah."], a: 0 ,materi: "Kalimat persuasif disampaikan dengan nada sopan dan memberikan alasan atau keuntungan tambahan untuk meluluhkan hati lawan bicara. Jawabannya adalah Boleh kurang sedikit, Bu? Nanti saya beli dua.."},
                { q: "Faktor utama yang menentukan keberhasilan suatu proses negosiasi adalah...", options: ["Kesediaan untuk berkompromi", "Suara yang paling lantang", "Mempertahankan ego masing-masing"], a: 0 ,materi: "Tanpa adanya kelonggaran atau kompromi dari kedua belah pihak, kesepakatan bersama akan sangat sulit terwujud. Jawabannya adalah Kesediaan untuk berkompromi."},
                { q: "Selain dalam bentuk dialog, teks negosiasi juga dapat disajikan dalam bentuk...", options: ["Surat penawaran niaga", "Puisi rakyat", "Cerita pendek"], a: 0 ,materi: "Dalam dunia bisnis formal, proses pengajuan dan penawaran kerja sama sering ditulis melalui surat resmi seperti surat permintaan dan surat penawaran barang. Jawabannya adalah Surat penawaran niaga."}
            ]

        }
    },
    "b_madura": {
        name: "Bahasa Madura",
        subCategories: {
            "madura halus": [
                { q: "Apa bahasa Maduranya 'makan' dalam tingkatan halus?", options: ["Ngakan", "Adhâ'âr", "Neka"], a: 1 ,materi: "Dalam tingkatan bahasa Madura halus (Engghi-Bhunten), kata 'ngakan' berubah menjadi bentuk yang lebih sopan untuk menghormati orang lain. Jawabannya adalah Adhâ'âr."},
                { q: "Apa bahasa Maduranya 'tidur' dalam ragam halus?", options: ["Asaren", "Kater tidur", "Pote"], a: 0 , materi: "Kata 'tedung' (tidur) merupakan ragam kasar/biasa, sedangkan dalam ragam halus digunakan istilah khusus yang sopan. Jawabannya adalah Asaren."},
                { q: "Kata 'bâ’na' dalam bahasa Madura artinya adalah...", options: ["Panjenengan", "Kaulâ", "Salèrana"], a: 0 ,materi: "Kata bâ'na termasuk dalam ragam biasa/akrab (Enjâ'-Îya) yang digunakan untuk menyebut lawan bicara sebaya atau lebih muda. Jawabannya adalah Panjenengan ."},
                { q: "Apa bahasa Maduranya 'terima kasih'?", options: ["Mator sakalangkong", "Salam santong", "Aje' aje'"], a: 0 ,materi: "Ungkapan standar dan sopan untuk menyampaikan rasa terima kasih dalam bahasa Madura adalah mator sakalangkong. Jawabannya adalah Mator sakalangkong."},
                { q: "Apa bahasa Maduranya 'rumah'?", options: ["Panggonan", "Bâḍâ", "Bengko"], a: 2 ,materi: "Dalam ragam biasa (Enjâ'-Îya), rumah disebut bengko (sedangkan dalam ragam halus disebut compo' atau dâlem). Jawabannya adalah Bengko."},
                { q: "Bahasa Madura halus untuk kata 'pergi' adalah...", options: ["Mangsah", "Olad", "Mole"], a: 0 ,materi: "Untuk menyatakan pergi atau berangkat secara sopan dalam ragam halus digunakan kata mangsah (berbeda dengan èntar pada ragam biasa). Jawabannya adalah Mangsah."},
                { q: "Apa arti kata 'Maju' dalam bahasa Indonesia?", options: ["Bhubhâr", "Majhu", "Rabu"], a: 1 ,materi: "Kata maju memiliki arti yang sama dalam bahasa Indonesia, yakni bergerak ke depan atau berkembang. Jawabannya adalah Majhu."},
                { q: "Bahasa Madura halus untuk kata 'melihat' adalah...", options: ["Ngeneng", "Meleng", "Mangsah"], a: 0 ,materi: "Untuk menghaluskan kata kerja melihat/memandang kepada lawan bicara yang dihormati, digunakan kata ngeneng (atau mèrsanè). Jawabannya adalah Ngeneng."},
                { q: "Apa arti kata 'Sore' dalam bahasa Madura?", options: ["Lemmal", "Soro", "Pagi"], a: 0 ,materi: "Penyebutan keterangan waktu sore pada opsi soal tersebut merujuk pada kata lemmal (dalam dialek umum sering juga disebut sorè). Jawabannya adalah Lemmal."},
                { q: "Tingkatan bahasa Madura yang paling halus disebut...", options: ["Engghi-Bhunten", "Enjâ'-Îya", "Biasa"], a: 0 ,materi: "Bahasa Madura memiliki tiga tingkatan utama, dan tingkatan tertinggi yang paling halus untuk menghormati orang tua atau tokoh adalah Èngghi-Bhunten. Jawabannya adalah Èngghi-Bhunten."},
                { q: "Bahasa Madura halus untuk kata 'saya' atau 'aku' adalah...", options: ["Kaulâ / abdina", "Sengko'", "Bâ'na"], a: 0 ,materi: "Untuk merendahkan diri dan menghormati lawan bicara dalam ragam Engghi-Bhunten, kata 'sengko'' diganti dengan kata ganti yang lebih halus. Jawabannya adalah Kaulâ / abdina."},
                { q: "Bahasa Madura halus untuk kata 'kamu' atau 'Anda' adalah...", options: ["Panjenengan / sampèyan", "Bâ'na", "Kake"], a: 0 ,materi: "Sapaan kepada orang kedua yang lebih tua atau baru dikenal menggunakan kata ganti yang menunjukkan rasa hormat. Jawabannya adalah Panjenengan / sampèyan."},
                { q: "Apa bahasa Madura halus untuk kata 'minum'?", options: ["Ngobhi", "Ngenom", "Adhâ'âr"], a: 0 ,materi: "Kata 'ngenom' (minum) merupakan ragam biasa, sedangkan dalam ragam halus (Engghi-Bhunten) digunakan istilah yang lebih santun. Jawabannya adalah Ngobhi."},
                { q: "Apa bahasa Madura halus untuk kata 'pulang'?", options: ["Paleman / kondur", "Mole", "Entar"], a: 0 ,materi: "Kata 'mole' (pulang) dalam bahasa Madura akrab berubah menjadi bentuk halus saat ditujukan kepada orang yang dihormati. Jawabannya adalah Paleman / kondur."},
                { q: "Ungkapan bahasa Madura yang digunakan untuk meminta maaf adalah...", options: ["Saporana", "Sakalangkong", "Engghi bhunten"], a: 0 ,materi: "Kata dasar 'sapora' berarti maaf, sehingga 'saporana' atau 'nyo'on sapora' digunakan untuk memohon maaf dengan sopan. Jawabannya adalah Saporana."}
            ],
            "madura kasar": [
                { q: "Tingkatan bahasa Madura kasar atau akrab yang digunakan antar teman sebaya disebut...", options: ["Enjâ'-Îya", "Engghi-Bhunten", "Engghi-Enten"], a: 0, materi: "Tingkatan bahasa Madura yang paling umum dipakai dalam percakapan akrab antarteman sebaya atau kepada orang yang lebih muda adalah Enjâ'-Îya (ragam kasar/biasa). Jawabannya adalah Enjâ'-Îya." },
                { q: "Apa bahasa Madura kasar/akrab untuk kata 'saya' atau 'aku'?", options: ["Sèngko'", "Kaulâ", "Abdina"], a: 0, materi: "Dalam ragam Enjâ'-Îya, kata ganti orang pertama tunggal (saya/aku) adalah sèngko', sedangkan dalam ragam halus menggunakan kaulâ atau abdina. Jawabannya adalah Sèngko'." },
                { q: "Apa bahasa Madura kasar/akrab untuk kata 'kamu'?", options: ["Bâ'na / Kakè", "Panjenengan", "Sampèyan"], a: 0, materi: "Kata bâ'na atau kakè dipakai untuk menyapa lawan bicara yang sudah akrab atau usianya lebih muda dalam ragam Enjâ'-Îya. Jawabannya adalah Bâ'na / Kakè." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'makan'?", options: ["Ngakan", "Adhâ'âr", "Nèddhâ"], a: 0, materi: "Dalam percakapan sehari-hari ragam biasa/kasar, kata kerja makan disebut ngakan (berbeda dengan adhâ'âr pada ragam halus). Jawabannya adalah Ngakan." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'minum'?", options: ["Ngènom", "Ngobhi", "Adhâ'âr"], a: 0, materi: "Kata ngènom digunakan dalam ragam Enjâ'-Îya untuk menyatakan kegiatan minum, sedangkan bentuk halusnya adalah ngobhi. Jawabannya adalah Ngènom." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'tidur'?", options: ["Tèdung", "Asarèn", "Toju'"], a: 0, materi: "Dalam ragam biasa/akrab, tidur disebut tèdung, sedangkan dalam ragam halus untuk menghormati orang lain disebut asarèn. Jawabannya adalah Tèdung." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'pergi'?", options: ["Èntar / Lako", "Mangsah", "Mèyos"], a: 0, materi: "Kata èntar digunakan dalam percakapan sehari-hari ragam biasa untuk menyatakan pergi ke suatu tempat. Jawabannya adalah Èntar / Lako." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'pulang'?", options: ["Molè", "Kondur", "Palèman"], a: 0, materi: "Dalam ragam akrab Enjâ'-Îya, kata pulang disebut molè, sedangkan bentuk halusnya adalah kondur atau palèman. Jawabannya adalah Molè." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'rumah'?", options: ["Bengko", "Compo'", "Dâlem"], a: 0, materi: "Kata bengko merupakan sebutan rumah dalam ragam biasa/akrab, sedangkan compo' atau dâlem dipakai dalam ragam halus. Jawabannya adalah Bengko." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'melihat'?", options: ["Ngoladhi / Nèngghu", "Mèrsanè", "Ngeneng"], a: 0, materi: "Dalam ragam biasa/akrab, aktivitas melihat atau menonton disebut ngoladhi atau nèngghu. Jawabannya adalah Ngoladhi / Nèngghu." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'duduk'?", options: ["Toju'", "Alengghi", "Manjheng"], a: 0, materi: "Kata kerja duduk dalam ragam Enjâ'-Îya adalah toju', sedangkan bentuk halusnya adalah alengghi. Jawabannya adalah Toju'." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'tidak'?", options: ["Enjâ' / Ta'", "Bhunten", "Èngghi"], a: 0, materi: "Sesuai dengan nama tingkatannya (Enjâ'-Îya), kata 'tidak' dalam ragam kasar/biasa adalah enjâ' atau disingkat ta'. Jawabannya adalah Enjâ' / Ta'." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'iya'?", options: ["Îya", "Èngghi", "Bhunten"], a: 0, materi: "Kata 'iya' dalam ragam akrab Enjâ'-Îya diucapkan îya, sedangkan dalam ragam halus berubah menjadi èngghi. Jawabannya adalah Îya." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'berbicara' atau 'berkata'?", options: ["Acaca / Ngoca'", "Adhâbu", "Mator"], a: 0, materi: "Dalam percakapan biasa antar teman sebaya, berbicara disebut acaca atau ngoca', berbeda dengan adhâbu pada ragam halus. Jawabannya adalah Acaca / Ngoca'." },
                { q: "Apa bahasa Madura kasar/biasa untuk kata 'datang' atau 'tiba'?", options: ["Dâteng", "Rabu", "Mangsah"], a: 0, materi: "Kata dâteng digunakan dalam ragam Enjâ'-Îya untuk menyatakan datang, sedangkan dalam ragam halus disebut rabu. Jawabannya adalah Dâteng." }
            ]

        }
    },
    "b_inggris": {
        name: "Bahasa Inggris",
        subCategories: {
            "teks prosedur": [
                { q: "What is the social function of a procedure text?", options: ["To tell how to make or do something", "To describe a specific place", "To tell past experiences"], a: 0 ,materi: "Fungsi sosial dari procedure text adalah menjelaskan kepada pembaca cara membuat atau melakukan sesuatu melalui urutan langkah yang jelas. Jawabannya adalah To tell how to make or do something."},
                { q: "What is the first generic structure of a procedure text?", options: ["Goal / Aim", "Materials", "Steps"], a: 0 ,materi: "Struktur umum pertama pada procedure text terletak di bagian judul atau pembuka yang menyatakan tujuan akhir dari kegiatan yang akan dilakukan. Jawabannya adalah Goal / Aim."},
                { q: "What tense is mostly used in procedure texts?", options: ["Simple Present Tense", "Simple Past Tense", "Present Continuous"], a: 0 ,materi: "Procedure text menggunakan bentuk waktu dasar (kata kerja bentuk pertama / V1) karena menyatakan instruksi atau fakta tindakan secara langsung. Jawabannya adalah Simple Present Tense."},
                { q: "Words like 'First', 'Second', 'Next', and 'Finally' are called...", options: ["Connectives / Temporal Conjunctions", "Adjectives", "Pronouns"], a: 0 ,materi: "Kata penghubung urutan waktu dipakai untuk menyusun tahapan langkah-langkah agar runtut dari awal hingga akhir. Jawabannya adalah Connectives / Temporal Conjunctions."},
                { q: "Which one is an example of an imperative sentence?", options: ["Cut the paper into two pieces.", "You can cut the paper.", "She cuts the paper."], a: 0 ,materi: "Kalimat perintah (imperative sentence) dalam bahasa Inggris selalu diawali langsung oleh kata kerja dasar (bare infinitive) tanpa subjek di depannya. Jawabannya adalah Cut the paper into two pieces."},
                { q: "What section lists the ingredients or tools needed?", options: ["Materials / Equipment", "Goal", "Resolution"], a: 0 ,materi: "Bagian kedua dalam struktur procedure text berisi daftar bahan makanan maupun peralatan yang harus disiapkan sebelum memulai langkah kerja. Jawabannya adalah Materials / Equipment."},
                { q: "Which of these is a recipe an example of?",audio: "inggris_prosedur7.mp3",  options: ["Procedure Text", "Narrative Text", "Recount Text"], a: 0 ,materi: "Resep masakan atau minuman memuat tujuan, daftar bahan, serta urutan cara pembuatan sehingga termasuk jenis teks prosedur. Jawabannya adalah Procedure Text."},
                { q: "What does 'Add' mean in Indonesian?",audio: "inggris_prosedur8.mp3", options: ["To put in", "To cut", "To stir"], a: 0 , materi: "Kata kerja 'add' sering muncul dalam instruksi resep untuk meminta pembaca memasukkan bahan tambahan ke dalam adonan atau wadah. Jawabannya adalah To put in."},
                { q: "What does 'Stir well' mean?",audio: "inggris_prosedur9.mp3", options: ["Mix evenly", "Boil until cooked", "Cut into small pieces"], a: 0 ,materi: "Kata 'stir' berarti mengaduk, sedangkan kata keterangan 'well' menunjukkan cara melakukannya dengan baik hingga tercampur merata. Jawabannya adalah Mix evenly."},
                { q: "Which sentence uses action verbs?", options: ["Pour the water into the glass.", "The water is cold.", "Water is good."], a: 0 ,materi: "Action verb adalah kata kerja yang menunjukkan tindakan fisik secara nyata seperti menuangkan (pour), memotong, atau mencampur. Jawabannya adalah Pour the water into the glass."},
                { q: "What is the last part of a procedure text structure?", options: ["Steps / Methods", "Orientation", "Complication"], a: 0 ,materi: "Setelah tujuan dan bahan dijelaskan, bagian penutup utama pada procedure text adalah urutan langkah pengerjaan dari awal sampai selesai. Jawabannya adalah Steps / Methods."},
                { q: "Which word is an adverb of manner commonly found in recipes?", options: ["Slowly", "Knife", "Bowl"], a: 0, materi: "Adverb of manner digunakan untuk menjelaskan cara melakukan suatu tindakan, dan biasanya berakhiran -ly seperti 'slowly' (secara perlahan) atau 'carefully'. Jawabannya adalah Slowly."},
                { q: "What does 'Boil the water for 5 minutes' mean?", options: ["Heat the water until it bubbles for 5 minutes", "Cool the water for 5 minutes", "Pour out the water after 5 minutes"], a: 0, materi: "Kata kerja 'boil' berarti merebus hingga mendidih, diikuti keterangan durasi waktu pengerjaan. Jawabannya adalah Rebus air selama 5 menit."},
                { q: "Which of the following is NOT a procedure text?", options: ["A fairy tale about Cinderella", "How to use a washing machine", "How to make fried rice"], a: 0, materi: "Dongeng atau cerita rakyat seperti Cinderella termasuk dalam Narrative Text yang bertujuan menghibur, bukan memberikan panduan langkah kerja. Jawabannya adalah A fairy tale about Cinderella."},
                { q: "What does 'Peel the onion' mean?", options: ["Remove the outer skin of the onion", "Fry the onion", "Chop the onion"], a: 0, materi: "Kata kerja 'peel' digunakan dalam instruksi memasak untuk perintah mengupas kulit buah atau sayuran. Jawabannya adalah Kupas bawangnya."}
            ],
            "teks naratif": [
                { q: "What is the main social function of a narrative text?", options: ["To amuse or entertain the readers", "To explain how to make something", "To describe a specific object"], a: 0, materi: "Fungsi sosial utama dari narrative text adalah menghibur pembaca melalui kisah fiksi maupun legenda yang memiliki alur konflik dan penyelesaian. Jawabannya adalah To amuse or entertain the readers." },
                { q: "Which generic structure introduces the characters, time, and place of the story?", options: ["Orientation", "Complication", "Resolution"], a: 0, materi: "Bagian pembuka dalam narrative text disebut orientation yang berfungsi memperkenalkan tokoh, latar waktu, dan tempat kejadian cerita. Jawabannya adalah Orientation." },
                { q: "What tense is predominantly used in narrative texts?", options: ["Simple Past Tense", "Simple Present Tense", "Simple Future Tense"], a: 0, materi: "Karena menceritakan kisah yang terjadi di masa lampau atau cerita khayalan, narrative text dominan menggunakan kata kerja bentuk kedua (Simple Past Tense). Jawabannya adalah Simple Past Tense." },
                { q: "The part of a narrative text where the problem or conflict starts to develop is called...", options: ["Complication", "Orientation", "Re-orientation"], a: 0, materi: "Complication merupakan inti alur cerita tempat munculnya masalah, krisis, hingga klimaks yang dialami oleh tokoh utama. Jawabannya adalah Complication." },
                { q: "How the problem in a narrative story is solved is explained in the...", options: ["Resolution", "Complication", "Identification"], a: 0, materi: "Resolution adalah bagian penyelesaian masalah dalam cerita, baik berakhir bahagia (happy ending) maupun sedih (sad ending). Jawabannya adalah Resolution." },
                { q: "Which of the following is an example of a narrative text?", options: ["The Legend of Malin Kundang", "How to Make a Cup of Tea", "My Borobudur Temple"], a: 0, materi: "Legenda, dongeng (fairy tale), fabel, dan cerita rakyat merupakan jenis-jenis teks naratif. Jawabannya adalah The Legend of Malin Kundang." },
                { q: "A story where animals act and speak like human beings is called a...",audio:"inggris_naratif7.mp3", options: ["Fable", "Myth", "Biography"], a: 0, materi: "Fabel adalah cerita fiksi naratif yang tokoh-tokohnya berupa binatang dengan watak menyerupai manusia untuk menyampaikan pesan moral. Jawabannya adalah Fable." },
                { q: "What is the moral lesson or closing comment at the end of a narrative text called?",audio:"inggris_naratif8.mp3", options: ["Coda / Re-orientation", "Complication", "Materials"], a: 0, materi: "Coda atau re-orientation bersifat opsional di akhir cerita dan berisi kesimpulan atau pesan moral yang dapat dipetik pembaca. Jawabannya adalah Coda / Re-orientation." },
                { q: "Which time conjunction is commonly found at the beginning of a fairy tale?",audio:"inggris_naratif9.mp3", options: ["Once upon a time", "First of all", "In conclusion"], a: 0, materi: "Ungkapan waktu lampau seperti 'Once upon a time' atau 'Long time ago' sering menjadi penanda pembuka dongeng. Jawabannya adalah Once upon a time." },
                { q: "Which verb is in the Simple Past Tense form?", options: ["Went", "Go", "Going"], a: 0, materi: "Kata 'went' merupakan bentuk lampau (Verb 2) dari kata kerja dasar 'go' yang sering dipakai dalam teks naratif. Jawabannya adalah Went." },
                { q: "What type of narrative text tells traditional stories about gods, heroes, or natural phenomena?", options: ["Myth", "Recipe", "News Item"], a: 0, materi: "Mitos (myth) adalah cerita rakyat tradisional yang berkaitan dengan kepercayaan kuno, dewa-dewi, atau asal-usul kejadian alam. Jawabannya adalah Myth." },
                { q: "In the story of 'The Lion and the Mouse', what kind of characters are used?", options: ["Talking animals", "Historical presidents", "Modern robots"], a: 0, materi: "Kisah Singa dan Tikus merupakan contoh fabel terkenal yang menampilkan hewan yang dapat berbicara dan saling menolong. Jawabannya adalah Talking animals." },
                { q: "Which word is an adjective often used to describe a villain in a story?", options: ["Cruel", "Kind", "Generous"], a: 0, materi: "Kata sifat 'cruel' berarti kejam dan sering dipakai untuk menggambarkan watak tokoh antagonis dalam teks naratif. Jawabannya adalah Cruel." },
                { q: "What is the climax of a narrative text?", options: ["The highest point of tension in the conflict", "The introduction of the setting", "The list of ingredients"], a: 0, materi: "Klimaks adalah puncak ketegangan konflik di dalam bagian complication sebelum cerita menuju penyelesaian. Jawabannya adalah The highest point of tension in the conflict." },
                { q: "Which sentence belongs to a narrative text?", options: ["Long ago, there lived a poor woodcutter in a forest.", "Mix the flour and sugar in a bowl.", "An elephant is the largest land animal."], a: 0, materi: "Kalimat tersebut menggunakan latar waktu lampau ('Long ago') dan kata kerja bentuk kedua ('lived') yang menjadi ciri khas pembuka cerita naratif. Jawabannya adalah Long ago, there lived a poor woodcutter in a forest." }
            ],
            "teks deskriptif": [
                { q: "What is the purpose of a descriptive text?", options: ["To describe a particular person, place, or thing", "To tell a sequence of past events", "To persuade people to buy a product"], a: 0, materi: "Descriptive text bertujuan menggambarkan ciri-ciri khusus dari seseorang, tempat, atau benda tertentu secara rinci. Jawabannya adalah To describe a particular person, place, or thing." },
                { q: "What are the two generic structures of a descriptive text?", options: ["Identification and Description", "Orientation and Events", "Goal and Steps"], a: 0, materi: "Struktur teks deskriptif terdiri atas Identification (pengenalan objek) dan Description (penjabaran ciri-ciri detail objek). Jawabannya adalah Identification and Description." },
                { q: "Which tense is mainly used in a descriptive text?", options: ["Simple Present Tense", "Simple Past Tense", "Past Continuous Tense"], a: 0, materi: "Descriptive text menggunakan Simple Present Tense karena menjelaskan fakta, sifat, atau keadaan objek yang berlaku saat ini. Jawabannya adalah Simple Present Tense." },
                { q: "The part that introduces the specific object to be described is called...", options: ["Identification", "Description", "Resolution"], a: 0, materi: "Identification terletak di paragraf pertama untuk memperkenalkan nama, lokasi, atau gambaran umum objek yang akan dideskripsikan. Jawabannya adalah Identification." },
                { q: "Which part explains the parts, qualities, and characteristics of the object?", options: ["Description", "Identification", "Complication"], a: 0, materi: "Bagian Description memuat rincian bentuk, warna, ukuran, sifat, maupun keunikan dari objek yang dibahas. Jawabannya adalah Description." },
                { q: "Which word class is heavily used in descriptive texts to give detailed qualities?", options: ["Adjectives", "Imperative verbs", "Past participles"], a: 0, materi: "Kata sifat (adjectives) seperti beautiful, tall, ancient, atau spacious sangat banyak dipakai untuk memperjelas gambaran objek. Jawabannya adalah Adjectives." },
                { q: "Which of the following is an appropriate title for a descriptive text?", options: ["My Beloved Cat, Milo", "How to Wash Your Hands", "My Holiday in Bali Last Year"], a: 0, materi: "Descriptive text berfokus pada satu objek spesifik (misalnya hewan peliharaan bernama Milo), bukan objek umum atau urutan kejadian masa lalu. Jawabannya adalah My Beloved Cat, Milo." },
                { q: "Choose the correct Simple Present Tense sentence for a descriptive text:", options: ["Borobudur Temple has many stupas.", "Borobudur Temple have many stupas.", "Borobudur Temple having many stupas."], a: 0, materi: "Karena subjek 'Borobudur Temple' bersifat tunggal (it), kata kerja kepemilikan yang tepat dalam Simple Present Tense adalah 'has'. Jawabannya adalah Borobudur Temple has many stupas." },
                { q: "What does the adjective 'spacious' mean when describing a room?", options: ["Large and having plenty of room", "Very dark and small", "Dirty and messy"], a: 0, materi: "Kata 'spacious' berarti luas atau lega, sehingga sering digunakan untuk mendeskripsikan ruangan atau bangunan. Jawabannya adalah Large and having plenty of room." },
                { q: "Which linking verb is commonly used in descriptive sentences?", options: ["Is / Are", "Did", "Will"], a: 0, materi: "Kata kerja penghubung (to be) bentuk present seperti 'is' dan 'are' sering dipakai untuk menghubungkan subjek dengan kata sifatnya. Jawabannya adalah Is / Are." },
                { q: "What is the difference between Descriptive Text and Report Text?", options: ["Descriptive describes a specific object; Report describes general classes", "Descriptive uses Past Tense; Report uses Future Tense", "Descriptive has steps; Report has orientation"], a: 0, materi: "Descriptive text membahas objek spesifik (contoh: kucingku bernama Kitty), sedangkan Report text membahas kelompok secara umum (contoh: kucing secara ilmiah). Jawabannya adalah Descriptive describes a specific object; Report describes general classes." },
                { q: "Which sentence describes physical appearance?", options: ["She has long straight hair and brown eyes.", "She went to the library yesterday.", "Please open the window carefully."], a: 0, materi: "Kalimat tersebut menjabarkan ciri-ciri fisik rambut dan warna mata seseorang secara rinci. Jawabannya adalah She has long straight hair and brown eyes." },
                { q: "What does 'scenic' mean when describing a tourist destination?", options: ["Having beautiful natural views", "Full of noisy traffic", "Expensive to visit"], a: 0, materi: "Kata 'scenic' digunakan untuk menggambarkan tempat wisata yang memiliki pemandangan alam yang indah. Jawabannya adalah Having beautiful natural views." },
                { q: "Identify the adjective in the sentence: 'The beach has white sand.'", options: ["White", "Beach", "Sand"], a: 0, materi: "Kata 'white' berfungsi sebagai kata sifat (adjective) yang menerangkan warna dari kata benda 'sand' (pasir). Jawabannya adalah White." },
                { q: "Which of these topics is best suited for a descriptive text?", options: ["Raja Ampat Islands", "How to Cook Noodles", "The Story of Snow White"], a: 0, materi: "Raja Ampat merupakan tempat spesifik yang kaya akan keindahan alam sehingga tepat ditulis dalam bentuk descriptive text. Jawabannya adalah Raja Ampat Islands." }
            ],
            "teks recount": [
                { q: "What is the social function of a recount text?", options: ["To retell past events or experiences", "To give instructions on how to do something", "To describe a specific animal"], a: 0, materi: "Recount text bertujuan menceritakan kembali rangkaian peristiwa atau pengalaman pribadi yang sudah terjadi di masa lampau secara berurutan. Jawabannya adalah To retell past events or experiences." },
                { q: "What is the correct generic structure of a recount text?", options: ["Orientation - Events - Re-orientation", "Identification - Description", "Goal - Materials - Steps"], a: 0, materi: "Struktur recount text diawali pengenalan latar (Orientation), diikuti urutan kejadian (Events), dan ditutup kesan pribadi (Re-orientation). Jawabannya adalah Orientation - Events - Re-orientation." },
                { q: "Which tense is primarily used in recount texts?", options: ["Simple Past Tense", "Simple Present Tense", "Present Perfect Tense"], a: 0, materi: "Karena seluruh peristiwa terjadi di waktu lampau, recount text menggunakan Simple Past Tense (Verb 2 atau was/were). Jawabannya adalah Simple Past Tense." },
                { q: "What information is given in the 'Orientation' of a recount text?", options: ["Who was involved, where, and when it happened", "The moral value of a fairy tale", "The tools needed for an experiment"], a: 0, materi: "Bagian Orientation memberikan informasi pembuka mengenai tokoh yang terlibat, tempat kejadian, dan waktu peristiwa berlangsung. Jawabannya adalah Who was involved, where, and when it happened." },
                { q: "The chronological series of happenings in a recount text is called...", options: ["Events", "Complication", "Steps"], a: 0, materi: "Bagian Events menyajikan urutan peristiwa secara kronologis dari kejadian pertama hingga terakhir. Jawabannya adalah Events." },
                { q: "What does the 'Re-orientation' section usually contain?", options: ["Personal comment or summary of the experience", "The list of characters", "The main problem of the story"], a: 0, materi: "Re-orientation merupakan bagian penutup yang berisi rangkuman atau perasaan penulis terhadap pengalaman yang baru diceritakan. Jawabannya adalah Personal comment or summary of the experience." },
                { q: "Which of the following is an example of a recount text?", options: ["My Unforgettable Trip to Yogyakarta", "The Story of Sangkuriang", "How to Operate a Computer"], a: 0, materi: "Catatan perjalanan liburan pribadi merupakan salah satu bentuk personal recount text yang paling umum. Jawabannya adalah My Unforgettable Trip to Yogyakarta." },
                { q: "Choose the correct Simple Past verb to complete: 'Last Sunday, my family ___ to the zoo.'", options: ["Went", "Go", "Goes"], a: 0, materi: "Penanda waktu lampau 'Last Sunday' mengharuskan penggunaan kata kerja bentuk kedua, yaitu 'went'. Jawabannya adalah Went." },
                { q: "Which time adverbial signals a past event in a recount text?", options: ["Yesterday", "Tomorrow", "Right now"], a: 0, materi: "Kata keterangan waktu seperti 'yesterday', 'last week', dan 'two days ago' merupakan ciri khas penanda masa lampau. Jawabannya adalah Yesterday." },
                { q: "What is the main difference between Narrative Text and Recount Text?", options: ["Narrative has a climax/conflict; Recount retells chronological facts/experiences", "Narrative uses Present Tense; Recount uses Future Tense", "Narrative is non-fiction; Recount is always fairy tales"], a: 0, materi: "Narrative text memiliki konflik yang memuncak (complication), sedangkan recount text hanya menuturkan urutan kejadian nyata secara kronologis tanpa harus ada konflik dramatis. Jawabannya adalah Narrative has a climax/conflict; Recount retells chronological facts/experiences." },
                { q: "A recount text that tells the life story of a famous person is called a...", options: ["Biographical Recount", "Procedure Text", "Descriptive Text"], a: 0, materi: "Biografi termasuk dalam jenis factual/biographical recount karena menceritakan kembali perjalanan hidup seseorang di masa lalu. Jawabannya adalah Biographical Recount." },
                { q: "Which 'to be' is correct for the sentence: 'We ___ very happy during the camp.'", options: ["Were", "Was", "Are"], a: 0, materi: "Untuk subjek jamak 'We' dalam bentuk lampau (Simple Past Tense), kata kerja bantu yang tepat adalah 'were'. Jawabannya adalah Were." },
                { q: "Which conjunction is used to connect chronological events in a recount text?", options: ["After that", "However", "In order to"], a: 0, materi: "Kata penghubung waktu seperti 'after that', 'then', dan 'later' membantu menyusun urutan peristiwa dari awal sampai akhir. Jawabannya adalah After that." },
                { q: "Identify the past tense verb in: 'She took many photos at the museum.'", options: ["Took", "Photos", "Museum"], a: 0, materi: "Kata 'took' adalah bentuk lampau (Verb 2) dari kata kerja 'take' (mengambil). Jawabannya adalah Took." },
                { q: "Which sentence is suitable for the Re-orientation of a holiday recount?", options: ["It was the best holiday I have ever had.", "First, boil the water in a pan.", "Once upon a time, there was a king."], a: 0, materi: "Kalimat tersebut mengungkapkan kesan dan kepuasan penulis di akhir cerita pengalaman liburannya. Jawabannya adalah It was the best holiday I have ever had." }
            ],
            "grammar & tenses": [
                { q: "Which tense is used to express daily habits and general truths?", options: ["Simple Present Tense", "Simple Past Tense", "Past Continuous Tense"], a: 0, materi: "Simple Present Tense digunakan untuk menyatakan kebiasaan sehari-hari (habitual action) maupun kebenaran umum (general truth). Jawabannya adalah Simple Present Tense." },
                { q: "Choose the correct verb: 'She ___ to school every morning.'", options: ["Walks", "Walk", "Walked"], a: 0, materi: "Pada Simple Present Tense, subjek orang ketiga tunggal (She) memerlukan tambahan akhiran -s/-es pada kata kerja dasarnya. Jawabannya adalah Walks." },
                { q: "Which sentence uses the Present Continuous Tense correctly?", options: ["They are playing football right now.", "They is playing football right now.", "They play football right now."], a: 0, materi: "Present Continuous Tense menggunakan rumus 'to be (is/am/are) + Verb-ing' untuk tindakan yang sedang berlangsung saat ini. Jawabannya adalah They are playing football right now." },
                { q: "What is the past form (Verb 2) of the irregular verb 'eat'?", options: ["Ate", "Eated", "Eaten"], a: 0, materi: "'Eat' merupakan kata kerja tidak beraturan (irregular verb) yang bentuk keduanya berubah menjadi 'ate'. Jawabannya adalah Ate." },
                { q: "Choose the correct auxiliary verb: '___ you finish your homework yesterday?'", options: ["Did", "Do", "Does"], a: 0, materi: "Kalimat tanya dalam bentuk Simple Past Tense (ditandai kata 'yesterday') diawali dengan kata bantu 'Did'. Jawabannya adalah Did." },
                { q: "Which modal verb is used to express ability in the present?", options: ["Can", "Must", "Should"], a: 0, materi: "Modal 'can' digunakan untuk menyatakan kemampuan (ability) seseorang melakukan sesuatu di masa sekarang. Jawabannya adalah Can." },
                { q: "Select the correct comparative adjective: 'An elephant is ___ than a rabbit.'", options: ["Bigger", "Biggest", "Big"], a: 0, materi: "Untuk membandingkan dua hal (comparative), kata sifat satu suku kata mendapat akhiran '-er' diikuti kata 'than'. Jawabannya adalah Bigger." },
                { q: "Which preposition of time is used before days of the week (e.g., Monday)?", options: ["On", "In", "At"], a: 0, materi: "Preposisi 'on' digunakan sebelum nama hari dan tanggal spesifik, seperti 'on Monday' atau 'on August 17th'. Jawabannya adalah On." },
                { q: "Choose the correct pronoun: 'This book belongs to me. It is ___.'", options: ["Mine", "My", "Me"], a: 0, materi: "Possessive pronoun 'mine' digunakan di akhir kalimat untuk menyatakan kepemilikan tanpa diikuti kata benda lagi. Jawabannya adalah Mine." },
                { q: "Which sentence is in the Simple Future Tense?", options: ["I will visit my grandmother next week.", "I visited my grandmother last week.", "I am visiting my grandmother now."], a: 0, materi: "Simple Future Tense menggunakan kata bantu 'will + Verb 1' untuk menyatakan rencana atau kejadian di masa depan. Jawabannya adalah I will visit my grandmother next week." },
                { q: "What is the plural form of the noun 'child'?", options: ["Children", "Childs", "Childes"], a: 0, materi: "Kata 'child' memiliki bentuk jamak tidak beraturan (irregular plural), yaitu 'children'. Jawabannya adalah Children." },
                { q: "Choose the correct article: 'He wants to buy ___ umbrella.'", options: ["An", "A", "Many"], a: 0, materi: "Artikel 'an' digunakan sebelum kata benda tunggal yang diawali bunyi huruf vokal seperti 'umbrella'. Jawabannya adalah An." },
                { q: "Which word is a countable noun?", options: ["Apple", "Water", "Sugar"], a: 0, materi: "Countable noun adalah kata benda yang dapat dihitung jumlahnya satu per satu, seperti 'apple' (one apple, two apples). Jawabannya adalah Apple." },
                { q: "Choose the correct negative form: 'He ___ like spicy food.'", options: ["Doesn't", "Don't", "Isn't"], a: 0, materi: "Kalimat negatif Simple Present Tense untuk subjek tunggal 'He' menggunakan kata bantu 'does not' (doesn't) diikuti Verb 1. Jawabannya adalah Doesn't." },
                { q: "Which superlative adjective completes: 'Mount Everest is the ___ mountain in the world.'", options: ["Highest", "Higher", "High"], a: 0, materi: "Bentuk superlative menyatakan tingkatan paling tinggi dengan menambahkan akhiran '-est' setelah kata sandang 'the'. Jawabannya adalah Highest." }
            ]

        }
    },
    "pendidikan_pancasila": {
        name: "Pendidikan Pancasila",
        subCategories: {
            "UUD 1945": [
                { q: "Pembukaan UUD 1945 terdiri dari berapa alinea?", options: ["4 alinea", "3 alinea", "5 alinea"], a: 0 ,materi: "Pembukaan Undang-Undang Dasar 1945 memuat pokok-pokok pikiran fundamental negara yang tersusun secara runtut dalam empat bagian paragraf atau alinea. Jawabannya adalah 4 alinea."},
                { q: "Dasar negara Republik Indonesia adalah...", options: ["Pancasila", "UUD 1945", "Bhinneka Tunggal Ika"], a: 0 , materi: "Pancasila merupakan sumber dari segala sumber hukum dan pandangan hidup bangsa yang tercantum secara sah di dalam alinea keempat Pembukaan UUD 1945. Jawabannya adalah Pancasila."},
                { q: "Sila pertama Pancasila berbunyi...", options: ["Ketuhanan Yang Maha Esa", "Kemanusiaan yang adil dan beradab", "Persatuan Indonesia"], a: 0 ,materi: "Sila pertama menjadi landasan moral dan spiritual bangsa Indonesia yang menjamin kebebasan beragama serta bertakwa kepada Tuhan. Jawabannya adalah Ketuhanan Yang Maha Esa."},
                { q: "Lambang sila ke-4 Pancasila adalah...", options: ["Kepala Banteng", "Pohon Beringin", "Padi dan Kapas"], a: 0 ,materi: "Banteng merupakan hewan sosial yang suka berkumpul, sehingga melambangkan budaya musyawarah untuk mufakat dalam mengambil keputusan bersama. Jawabannya adalah Kepala Banteng."},
                { q: "Bhinneka Tunggal Ika memiliki arti...", options: ["Berbeda-beda tetapi tetap satu jua", "Bersatu kita teguh", "Bersama kita bisa"], a: 0 ,materi: "Semboyan negara yang dikutip dari kitab Sutasoma karya Mpu Tantular ini menegaskan bahwa keberagaman suku, agama, dan budaya tetap menyatu dalam bingkai NKRI. Jawabannya adalah Berbeda-beda tetapi tetap satu jua."},
                { q: "Negara Indonesia adalah negara hukum tercantum dalam UUD 1945 pasal...", options: ["Pasal 1 ayat (3)", "Pasal 27", "Pasal 30"], a: 0 ,materi: "Ketentuan hasil amandemen UUD 1945 ini menegaskan bahwa seluruh penyelenggaraan pemerintahan dan kehidupan bernegara harus tunduk pada aturan hukum, bukan kekuasaan semata. Jawabannya adalah Pasal 1 ayat (3)."},
                { q: "Lagu kebangsaan Indonesia adalah...", options: ["Indonesia Raya", "Garuda Pancasila", "Halo-Halo Bandung"], a: 0 ,materi: "Berdasarkan Pasal 36B UUD 1945, lagu ciptaan Wage Rudolf Supratman yang pertama kali dikumandangkan pada Kongres Pemuda II ditetapkan sebagai lagu kebangsaan. Jawabannya adalah Indonesia Raya."},
                { q: "Hari Kesaktian Pancasila diperingati setiap tanggal...", options: ["1 Oktober", "1 Juni", "17 Agustus"], a: 0 ,materi: "Peringatan ini ditetapkan untuk mengenang keberhasilan bangsa Indonesia mempertahankan ideologi Pancasila dari ancaman pemberontakan G30S/PKI pada tahun 1965. Jawabannya adalah 1 Oktober."},
                { q: "Badan yang merumuskan Pancasila adalah...", options: ["BPUPKI", "PPKI", "KNIP"], a: 0 ,materi: "Badan Penyelidik Usaha-usaha Persiapan Kemerdekaan Indonesia (BPUPKI) menggelar sidang pertama pada 29 Mei hingga 1 Juni 1945 khusus untuk merumuskan dasar negara. Jawabannya adalah BPUPKI."},
                { q: "Bentuk negara Indonesia berdasarkan UUD 1945 adalah...", options: ["Republik / Kesatuan", "Serikat", "Kerajaan"], a: 0 , materi: "Pasal 1 ayat (1) UUD 1945 menyatakan secara tegas bahwa Negara Indonesia ialah Negara Kesatuan yang berbentuk Republik. Jawabannya adalah Republik / Kesatuan."},
                { q: "UUD 1945 disahkan sebagai konstitusi negara oleh PPKI pada tanggal...", options: ["18 Agustus 1945", "17 Agustus 1945", "1 Juni 1945"], a: 0, materi: "Sehari setelah proklamasi kemerdekaan, Panitia Persiapan Kemerdekaan Indonesia (PPKI) bersidang untuk mengesahkan UUD 1945 serta memilih Presiden dan Wakil Presiden. Jawabannya adalah 18 Agustus 1945."},
                { q: "Kedaulatan berada di tangan rakyat dan dilaksanakan menurut Undang-Undang Dasar diatur dalam...", options: ["Pasal 1 ayat (2) UUD 1945", "Pasal 2 ayat (1) UUD 1945", "Pasal 3 ayat (1) UUD 1945"], a: 0, materi: "Pasal ini menegaskan prinsip demokrasi konstitusional di Indonesia, di mana kekuasaan tertinggi berada di tangan rakyat dan dijalankan sesuai aturan konstitusi. Jawabannya adalah Pasal 1 ayat (2) UUD 1945."},
                { q: "Bagian UUD 1945 yang tidak boleh diubah oleh siapa pun termasuk MPR adalah...", options: ["Pembukaan UUD 1945", "Pasal tentang pemerintahan daerah", "Aturan Peralihan"], a: 0, materi: "Mengubah Pembukaan UUD 1945 sama artinya dengan membubarkan Negara Kesatuan Republik Indonesia karena di dalamnya termuat Pancasila dan tujuan berdirinya negara. Jawabannya adalah Pembukaan UUD 1945."},
                { q: "Bendera Negara Indonesia ialah Sang Merah Putih tercantum dalam UUD 1945 pasal...", options: ["Pasal 35", "Pasal 36", "Pasal 36A"], a: 0, materi: "Bab XV UUD 1945 mengatur tentang atribut kenegaraan, dan pasal pertamanya secara khusus menetapkan bendera negara Sang Merah Putih. Jawabannya adalah Pasal 35."},
                { q: "Setiap warga negara berhak mendapat pendidikan tercantum dalam UUD 1945 pasal...", options: ["Pasal 31 ayat (1)", "Pasal 28A", "Pasal 33 ayat (1)"], a: 0, materi: "Konstitusi menjamin hak dasar setiap warga negara untuk memperoleh pengajaran dan pendidikan guna mencerdaskan kehidupan bangsa. Jawabannya adalah Pasal 31 ayat (1)."}
            ],
             "Pancasila": [
                { q: "Hari lahir Pancasila diperingati setiap tanggal...", options: ["1 Juni", "1 Oktober", "17 Agustus"], a: 0, materi: "Tanggal 1 Juni 1945 merupakan momentum ketika Ir. Soekarno menyampaikan pidato mengenai gagasan lima dasar negara dalam sidang BPUPKI. Jawabannya adalah 1 Juni." },
                { q: "Lambang sila kedua Pancasila yang berbunyi Kemanusiaan yang adil dan beradab adalah...", options: ["Rantai Emas", "Bintang Tunggal", "Pohon Beringin"], a: 0, materi: "Mata rantai berbentuk persegi dan lingkaran yang saling mengait melambangkan hubungan manusia laki-laki dan perempuan yang saling membantu. Jawabannya adalah Rantai Emas." },
                { q: "Sila ketiga Pancasila yang berbunyi Persatuan Indonesia dilambangkan dengan gambar...", options: ["Pohon Beringin", "Kepala Banteng", "Padi dan Kapas"], a: 0, materi: "Pohon beringin memiliki akar tunggang yang kuat dan rindang sehingga melambangkan tempat berteduh bagi seluruh rakyat Indonesia yang beragam. Jawabannya adalah Pohon Beringin." },
                { q: "Lambang sila kelima Pancasila yang mencerminkan kesejahteraan sosial bagi seluruh rakyat adalah...", options: ["Padi dan Kapas", "Rantai Emas", "Bintang Tunggal"], a: 0, materi: "Padi dan kapas melambangkan kebutuhan dasar manusia yaitu pangan dan sandang sebagai syarat utama tercapainya kemakmuran bersama. Jawabannya adalah Padi dan Kapas." },
                { q: "Panitia kecil beranggotakan sembilan tokoh yang merumuskan Piagam Jakarta disebut...", options: ["Panitia Sembilan", "Panitia Delapan", "Panitia Perancang UUD"], a: 0, materi: "Panitia Sembilan berhasil menyusun rancangan mukadimah hukum dasar pada 22 Juni 1945 yang dikenal sebagai Piagam Jakarta (Jakarta Charter). Jawabannya adalah Panitia Sembilan." },
                { q: "Kedudukan Pancasila sebagai dasar untuk mengatur penyelenggaraan ketatanegaraan Indonesia disebut...", options: ["Dasar Negara", "Pandangan Hidup Bangsa", "Perjanjian Luhur"], a: 0, materi: "Sebagai dasar negara, Pancasila menjadi fondasi utama dan sumber dari segala sumber hukum dalam mengatur pemerintahan negara. Jawabannya adalah Dasar Negara." },
                { q: "Sikap menghormati teman yang sedang menjalankan ibadah sesuai agamanya merupakan pengamalan sila ke...", options: ["1", "2", "3"], a: 0, materi: "Toleransi antarumat beragama dan menghargai kebebasan beribadah merupakan wujud nyata pengamalan nilai Ketuhanan Yang Maha Esa. Jawabannya adalah 1." },
                { q: "Mengutamakan musyawarah untuk mencapai mufakat dalam mengambil keputusan bersama sesuai dengan sila ke...", options: ["4", "3", "5"], a: 0, materi: "Sila keempat mengajarkan nilai kerakyatan yang mengedepankan diskusi, menghargai pendapat orang lain, dan keputusan bersama. Jawabannya adalah 4." },
                { q: "Perilaku menjenguk teman yang sakit dan membantu korban bencana alam mencerminkan pengamalan sila ke...", options: ["2", "1", "4"], a: 0, materi: "Kepedulian terhadap penderitaan sesama manusia merupakan wujud nilai kemanusiaan yang adil dan beradab. Jawabannya adalah 2." },
                { q: "Bangga menggunakan produk buatan dalam negeri dan menjaga kerukunan antarsuku merupakan cerminan sila ke...", options: ["3", "2", "5"], a: 0, materi: "Rasa cinta tanah air serta menempatkan persatuan bangsa di atas kepentingan golongan termasuk pengamalan sila Persatuan Indonesia. Jawabannya adalah 3." },
                { q: "Bersikap adil terhadap sesama dan tidak bergaya hidup mewah mencerminkan nilai Pancasila sila ke...", options: ["5", "4", "2"], a: 0, materi: "Sila kelima menekankan keseimbangan antara hak dan kewajiban, kerja keras, serta keadilan sosial bagi seluruh masyarakat. Jawabannya adalah 5." },
                { q: "Rumusan Pancasila yang sah dan mengikat secara konstitusional tercantum dalam...", options: ["Pembukaan UUD 1945 alinea ke-4", "Batang Tubuh UUD 1945", "Ketetapan MPR"], a: 0, materi: "Susunan sila-sila Pancasila yang sah ditetapkan oleh PPKI pada tanggal 18 Agustus 1945 di dalam alinea keempat Pembukaan UUD 1945. Jawabannya adalah Pembukaan UUD 1945 alinea ke-4." },
                { q: "Tiga tokoh yang menyampaikan usulan rumusan dasar negara pada sidang pertama BPUPKI adalah...", options: ["Muhammad Yamin, Soepomo, dan Soekarno", "Soekarno, Hatta, dan Sjahrir", "Ahmad Soebardjo, Wachid Hasyim, dan Agus Salim"], a: 0, materi: "Ketiga tokoh tersebut menyampaikan gagasan dasar negara secara berurutan pada tanggal 29 Mei, 31 Mei, dan 1 Juni 1945. Jawabannya adalah Muhammad Yamin, Soepomo, dan Soekarno." },
                { q: "Pancasila sebagai pedoman tingkah laku sehari-hari masyarakat Indonesia berkedudukan sebagai...", options: ["Pandangan Hidup Bangsa", "Ideologi Tertutup", "Hukum Adat"], a: 0, materi: "Sebagai pandangan hidup (way of life), nilai-nilai Pancasila menjadi petunjuk arah dalam memecahkan berbagai persoalan kehidupan bermasyarakat. Jawabannya adalah Pandangan Hidup Bangsa." },
                { q: "Lambang negara Republik Indonesia yang memuat perisai Pancasila di dadanya adalah...", options: ["Garuda Pancasila", "Burung Cenderawasih", "Elang Jawa"], a: 0, materi: "Berdasarkan Pasal 36A UUD 1945, lambang negara Indonesia ialah Garuda Pancasila dengan semboyan Bhinneka Tunggal Ika. Jawabannya adalah Garuda Pancasila." }
            ],
            "NKRI & Bhinneka Tunggal Ika": [
                { q: "Semboyan Bhinneka Tunggal Ika pertama kali ditulis oleh Mpu Tantular di dalam kitab...", options: ["Sutasoma", "Negarakertagama", "Arjunawiwaha"], a: 0, materi: "Kitab Sutasoma ditulis pada masa Kerajaan Majapahit dan memuat kalimat 'Bhinneka Tunggal Ika Tan Hana Dharma Mangrwa'. Jawabannya adalah Sutasoma." },
                { q: "Bentuk pemerintahan negara Indonesia menurut UUD 1945 adalah...", options: ["Republik", "Monarki", "Federasi"], a: 0, materi: "Indonesia menganut bentuk negara kesatuan dengan sistem pemerintahan republik yang kepala negaranya dipilih melalui mekanisme demokrasi. Jawabannya adalah Republik." },
                { q: "Sikap yang harus dikembangkan dalam menghadapi keberagaman suku, agama, dan budaya di Indonesia adalah...", options: ["Toleransi", "Etnosentrisme", "Fanatisme sempit"], a: 0, materi: "Toleransi adalah sikap saling menghormati dan menghargai perbedaan antarwarga negara demi menjaga keutuhan bangsa. Jawabannya adalah Toleransi." },
                { q: "Anggapan bahwa kebudayaan sukunya sendiri lebih tinggi daripada suku lain disebut...", options: ["Etnosentrisme", "Nasionalisme", "Patriotisme"], a: 0, materi: "Etnosentrisme merupakan sikap negatif yang memandang rendah budaya lain sehingga dapat memicu perpecahan bangsa. Jawabannya adalah Etnosentrisme." },
                { q: "Upaya pembelaan negara yang menjadi hak dan kewajiban setiap warga negara diatur dalam UUD 1945 pasal...", options: ["Pasal 27 ayat (3)", "Pasal 28B ayat (1)", "Pasal 34 ayat (1)"], a: 0, materi: "Pasal 27 ayat (3) UUD 1945 menegaskan bahwa setiap warga negara berhak dan wajib ikut serta dalam upaya pembelaan negara. Jawabannya adalah Pasal 27 ayat (3)." },
                { q: "Sistem pertahanan dan keamanan negara Indonesia melibatkan TNI dan Polri sebagai kekuatan utama serta rakyat sebagai...", options: ["Kekuatan pendukung", "Kekuatan inti", "Pengawas militer"], a: 0, materi: "Pasal 30 ayat (2) UUD 1945 mengatur Sistem Pertahanan dan Keamanan Rakyat Semesta (Sishankamrata) dengan rakyat sebagai kekuatan pendukung. Jawabannya adalah Kekuatan pendukung." },
                { q: "Wawasan Nusantara merupakan cara pandang bangsa Indonesia mengenai diri dan lingkungannya sebagai satu kesatuan...", options: ["Ideologi, politik, ekonomi, sosial budaya, dan pertahanan keamanan", "Wilayah daratan saja", "Pemerintahan pusat saja"], a: 0, materi: "Wawasan Nusantara memandang kepulauan Indonesia beserta seluruh isinya sebagai satu kesatuan utuh dalam aspek Ipoholeksosbudhankam. Jawabannya adalah Ideologi, politik, ekonomi, sosial budaya, dan pertahanan keamanan." },
                { q: "Sikap rela berkorban demi membela tanah air, bangsa, dan negara disebut...", options: ["Patriotisme", "Chauvinisme", "Individualisme"], a: 0, materi: "Patriotisme mencerminkan semangat cinta tanah air yang diwujudkan melalui pengabdian dan kesiapan berkorban untuk kejayaan bangsa. Jawabannya adalah Patriotisme." },
                { q: "Bahasa resmi persatuan negara Indonesia menurut Pasal 36 UUD 1945 adalah...", options: ["Bahasa Indonesia", "Bahasa Melayu", "Bahasa Jawa"], a: 0, materi: "Bahasa Indonesia berfungsi sebagai bahasa nasional dan bahasa resmi negara yang mempersatukan berbagai daerah di Nusantara. Jawabannya adalah Bahasa Indonesia." },
                { q: "Faktor utama yang memperkuat persatuan dan kesatuan bangsa Indonesia adalah...", options: ["Sumpah Pemuda, Pancasila, dan Bhinneka Tunggal Ika", "Persaingan antardaerah", "Perbedaan kepentingan golongan"], a: 0, materi: "Ketiga pilar pemersatu tersebut menjadi pengikat sejarah dan ideologi yang menyatukan seluruh masyarakat Indonesia. Jawabannya adalah Sumpah Pemuda, Pancasila, dan Bhinneka Tunggal Ika." },
                { q: "Contoh keikutsertaan pelajar dalam menjaga keutuhan NKRI di lingkungan sekolah adalah...", options: ["Mengikuti upacara bendera dengan khidmat dan belajar giat", "Memilih teman dari daerah yang sama saja", "Mengabaikan tata tertib sekolah"], a: 0, materi: "Disiplin mengikuti upacara bendera dan tekun menuntut ilmu merupakan bentuk bela negara yang paling sesuai bagi seorang pelajar. Jawabannya adalah Mengikuti upacara bendera dengan khidmat dan belajar giat." },
                { q: "Peristiwa bersejarah tanggal 28 Oktober 1928 yang mengikrarkan satu tanah air, satu bangsa, dan satu bahasa adalah...", options: ["Sumpah Pemuda", "Proklamasi Kemerdekaan", "Kebangkitan Nasional"], a: 0, materi: "Sumpah Pemuda menandai lahirnya kesadaran persatuan nasional melampaui batas-batas kedaerahan di seluruh Nusantara. Jawabannya adalah Sumpah Pemuda." },
                { q: "Keberagaman budaya daerah di Indonesia merupakan kekayaan bangsa yang harus kita...", options: ["Lestarikan dan banggakan", "Biarkan punah", "Seragamkan seluruhnya"], a: 0, materi: "Kesenian, rumah adat, pakaian tradisional, dan bahasa daerah adalah warisan budaya nasional yang wajib dijaga kelestariannya. Jawabannya adalah Lestarikan dan banggakan." },
                { q: "Ancaman terhadap keutuhan NKRI yang berasal dari dalam negeri contohnya adalah...", options: ["Konflik horizontal dan gerakan separatisme", "Agresi militer negara asing", "Pelanggaran wilayah laut oleh kapal asing"], a: 0, materi: "Konflik antargolongan dan upaya memisahkan diri dari NKRI merupakan ancaman internal yang dapat merusak persatuan bangsa. Jawabannya adalah Konflik horizontal dan gerakan separatisme." },
                { q: "Kerja sama antarwarga dalam membersihkan lingkungan sekitar tanpa membedakan latar belakang disebut...", options: ["Gotong royong", "Musyawarah", "Kompetisi"], a: 0, materi: "Gotong royong merupakan nilai luhur asli bangsa Indonesia yang mempererat rasa kebersamaan dan solidaritas sosial. Jawabannya adalah Gotong royong." }
            ],
            "Lembaga Negara & Demokrasi": [
                { q: "Lembaga negara yang memegang kekuasaan eksekutif atau menjalankan pemerintahan di Indonesia adalah...", options: ["Presiden", "DPR", "Mahkamah Agung"], a: 0, materi: "Menurut Pasal 4 ayat (1) UUD 1945, Presiden Republik Indonesia memegang kekuasaan pemerintahan menurut Undang-Undang Dasar. Jawabannya adalah Presiden." },
                { q: "Lembaga legislatif yang memiliki fungsi legislasi, anggaran, dan pengawasan adalah...", options: ["DPR", "BPK", "Mahkamah Konstitusi"], a: 0, materi: "Dewan Perwakilan Rakyat (DPR) bertugas membentuk undang-undang bersama Presiden, menyusun APBN, serta mengawasi jalannya pemerintahan. Jawabannya adalah DPR." },
                { q: "Lembaga negara yang berwenang memeriksa pengelolaan dan tanggung jawab tentang keuangan negara adalah...", options: ["BPK", "KPK", "Bank Indonesia"], a: 0, materi: "Badan Pemeriksa Keuangan (BPK) merupakan lembaga tinggi negara yang independen untuk mengaudit penggunaan keuangan negara. Jawabannya adalah BPK." },
                { q: "Lembaga yudikatif yang berwenang menguji undang-undang terhadap UUD 1945 dan memutus sengketa hasil pemilu adalah...", options: ["Mahkamah Konstitusi (MK)", "Mahkamah Agung (MA)", "Komisi Yudisial (KY)"], a: 0, materi: "Mahkamah Konstitusi berperan menjaga kemurnian konstitusi melalui kewenangan uji materiil undang-undang serta penyelesaian perselisihan hasil pemilu. Jawabannya adalah Mahkamah Konstitusi (MK)." },
                { q: "Lembaga negara yang berwenang mengubah dan menetapkan Undang-Undang Dasar adalah...", options: ["MPR", "DPR", "DPD"], a: 0, materi: "Majelis Permusyawaratan Rakyat (MPR) yang terdiri atas anggota DPR dan DPD memiliki kewenangan konstitusional untuk mengubah dan menetapkan UUD. Jawabannya adalah MPR." },
                { q: "Asas pemilihan umum di Indonesia disingkat menjadi LUBER JURDIL yang berarti...", options: ["Langsung, Umum, Bebas, Rahasia, Jujur, dan Adil", "Lancar, Utama, Bersih, Rapi, Jujur, dan Adil", "Langsung, Utama, Bebas, Resmi, Jelas, dan Adil"], a: 0, materi: "Pasal 22E ayat (1) UUD 1945 menegaskan bahwa pemilihan umum dilaksanakan secara langsung, umum, bebas, rahasia, jujur, dan adil setiap lima tahun sekali. Jawabannya adalah Langsung, Umum, Bebas, Rahasia, Jujur, dan Adil." },
                { q: "Lembaga peradilan tertinggi yang membawahi peradilan umum, agama, militer, dan tata usaha negara adalah...", options: ["Mahkamah Agung (MA)", "Mahkamah Konstitusi (MK)", "Komisi Yudisial (KY)"], a: 0, materi: "Mahkamah Agung berwenang mengadili pada tingkat kasasi serta menguji peraturan perundang-undangan di bawah undang-undang. Jawabannya adalah Mahkamah Agung (MA)." },
                { q: "Lembaga mandiri yang bertugas mengusulkan pengangkatan hakim agung dan menjaga kehormatan hakim adalah...", options: ["Komisi Yudisial (KY)", "Komisi Pemberantasan Korupsi (KPK)", "Ombudsman RI"], a: 0, materi: "Komisi Yudisial dibentuk berdasarkan Pasal 24B UUD 1945 untuk mengawasi perilaku serta menjaga keluhuran martabat hakim. Jawabannya adalah Komisi Yudisial (KY)." },
                { q: "Masa jabatan Presiden dan Wakil Presiden Republik Indonesia adalah lima tahun dan sesudahnya dapat dipilih kembali untuk...", options: ["Satu kali masa jabatan yang sama", "Dua kali masa jabatan yang sama", "Tidak terbatas"], a: 0, materi: "Pasal 7 UUD 1945 membatasi masa jabatan Presiden dan Wakil Presiden maksimal dua periode (lima tahun pertama dan satu kali pemilihan kembali). Jawabannya adalah Satu kali masa jabatan yang sama." },
                { q: "Lembaga perwakilan daerah yang anggota-anggotanya dipilih dari setiap provinsi melalui pemilu disebut...", options: ["DPD", "DPRD", "MPR"], a: 0, materi: "Dewan Perwakilan Daerah (DPD) mewakili aspirasi daerah serta ikut membahas rancangan undang-undang yang berkaitan dengan otonomi daerah. Jawabannya adalah DPD." },
                { q: "Dalam sistem pemerintahan presidensial di Indonesia, para menteri negara diangkat dan diberhentikan oleh...", options: ["Presiden", "DPR", "MPR"], a: 0, materi: "Sebagai kepala pemerintahan, Presiden memiliki hak prerogatif untuk mengangkat dan memberhentikan menteri-menteri pembantunya. Jawabannya adalah Presiden." },
                { q: "Hak DPR untuk menyelidiki pelaksanaan suatu undang-undang atau kebijakan pemerintah yang diduga bertentangan dengan peraturan disebut...", options: ["Hak Angket", "Hak Interpelasi", "Hak Menyatakan Pendapat"], a: 0, materi: "Hak angket memberikan kewenangan kepada DPR untuk melakukan penyelidikan mendalam terhadap kebijakan pemerintah yang berdampak luas. Jawabannya adalah Hak Angket." },
                { q: "Demokrasi yang diterapkan di Indonesia berlandaskan pada nilai-nilai luhur bangsa dan disebut...", options: ["Demokrasi Pancasila", "Demokrasi Liberal", "Demokrasi Terpimpin"], a: 0, materi: "Demokrasi Pancasila mengutamakan kedaulatan rakyat yang dijiwai oleh nilai ketuhanan, kemanusiaan, persatuan, musyawarah, dan keadilan sosial. Jawabannya adalah Demokrasi Pancasila." },
                { q: "Pemilihan umum di Indonesia diselenggarakan secara tetap setiap berapa tahun sekali?", options: ["5 tahun sekali", "4 tahun sekali", "6 tahun sekali"], a: 0, materi: "Pemilu untuk memilih anggota DPR, DPD, Presiden dan Wakil Presiden, serta DPRD dilaksanakan secara berkala lima tahun sekali. Jawabannya adalah 5 tahun sekali." },
                { q: "Lembaga penyelenggara pemilihan umum di Indonesia yang bersifat nasional, tetap, dan mandiri adalah...", options: ["KPU (Komisi Pemilihan Umum)", "Bawaslu", "DKPP"], a: 0, materi: "Komisi Pemilihan Umum bertugas merencanakan, melaksanakan, dan menetapkan hasil pemilihan umum secara nasional. Jawabannya adalah KPU (Komisi Pemilihan Umum)." }
            ],
            "Norma, Hukum & HAM": [
                { q: "Aturan atau kaidah yang bersumber dari hati nurani manusia tentang baik dan buruk disebut...", options: ["Norma Kesusilaan", "Norma Kesopanan", "Norma Hukum"], a: 0, materi: "Norma kesusilaan berasal dari bisikan hati nurani manusia, dengan sanksi berupa rasa bersalah atau penyesalan dalam diri. Jawabannya adalah Norma Kesusilaan." },
                { q: "Norma yang dibuat oleh lembaga negara yang berwenang dan memiliki sanksi tegas serta memaksa adalah...", options: ["Norma Hukum", "Norma Agama", "Norma Kesopanan"], a: 0, materi: "Norma hukum bersifat mengikat seluruh warga negara dan pelanggarnya dikenai sanksi nyata seperti denda atau pidana penjara. Jawabannya adalah Norma Hukum." },
                { q: "Aturan pergaulan yang timbul dari kebiasaan masyarakat setempat seperti mengucapkan salam saat bertamu disebut...", options: ["Norma Kesopanan", "Norma Hukum", "Norma Kesusilaan"], a: 0, materi: "Norma kesopanan berkaitan dengan tata krama pergaulan sehari-hari dengan sanksi sosial berupa celaan atau cemoohan masyarakat. Jawabannya adalah Norma Kesopanan." },
                { q: "Setiap warga negara memiliki kedudukan yang sama di dalam hukum dan pemerintahan diatur dalam UUD 1945 pasal...", options: ["Pasal 27 ayat (1)", "Pasal 28A", "Pasal 29 ayat (2)"], a: 0, materi: "Asas equality before the law menjamin tidak adanya perbedaan perlakuan hukum bagi seluruh warga negara Indonesia. Jawabannya adalah Pasal 27 ayat (1)." },
                { q: "Hak asasi manusia yang melekat pada diri setiap manusia sejak lahir merupakan anugerah dari...", options: ["Tuhan Yang Maha Esa", "Pemerintah", "Pengadilan"], a: 0, materi: "HAM bersifat kodrati dan universal sebagai pemberian Tuhan Yang Maha Esa yang wajib dihormati, dijunjung tinggi, dan dilindungi negara. Jawabannya adalah Tuhan Yang Maha Esa." },
                { q: "Hak untuk hidup serta mempertahankan hidup dan kehidupannya diatur dalam UUD 1945 pasal...", options: ["Pasal 28A", "Pasal 28E", "Pasal 31"], a: 0, materi: "Pasal 28A UUD 1945 menjamin hak paling mendasar setiap orang untuk hidup dan mempertahankan kehidupannya. Jawabannya adalah Pasal 28A." },
                { q: "Kemerdekaan berserikat dan berkumpul, mengeluarkan pikiran dengan lisan dan tulisan dijamin dalam UUD 1945 pasal...", options: ["Pasal 28", "Pasal 30", "Pasal 32"], a: 0, materi: "Pasal 28 UUD 1945 memberikan jaminan kebebasan berpendapat dan berorganisasi bagi warga negara sesuai koridor hukum. Jawabannya adalah Pasal 28." },
                { q: "Kewajiban utama setiap warga negara terhadap peraturan perundang-undangan yang berlaku adalah...", options: ["Mematuhi dan menaatinya", "Mengabaikannya jika tidak menguntungkan", "Mengubahnya sendiri"], a: 0, materi: "Kepatuhan warga negara terhadap hukum menciptakan ketertiban, keamanan, dan keadilan dalam kehidupan bermasyarakat. Jawabannya adalah Mematuhi dan menaatinya." },
                { q: "Peraturan perundang-undangan yang menempati urutan tertinggi dalam hierarki hukum di Indonesia adalah...", options: ["UUD Negara Republik Indonesia Tahun 1945", "Undang-Undang (UU)", "Peraturan Pemerintah (PP)"], a: 0, materi: "UUD 1945 merupakan hukum dasar tertulis tertinggi yang menjadi acuan bagi seluruh peraturan perundang-undangan di bawahnya. Jawabannya adalah UUD Negara Republik Indonesia Tahun 1945." },
                { q: "Contoh pelaksanaan kewajiban warga negara di jalan raya adalah...", options: ["Memakai helm standar dan mematuhi rambu lalu lintas", "Menggunakan trotoar untuk mengendarai motor", "Menerobos lampu merah saat jalan sepi"], a: 0, materi: "Tertib berlalu lintas melindungi keselamatan diri sendiri maupun pengguna jalan lainnya sesuai aturan hukum yang berlaku. Jawabannya adalah Memakai helm standar dan mematuhi rambu lalu lintas." },
                { q: "Lembaga independen di Indonesia yang bertugas melakukan pengkajian, penelitian, penyuluhan, dan pemantauan hak asasi manusia adalah...", options: ["Komnas HAM", "KPU", "BPK"], a: 0, materi: "Komisi Nasional Hak Asasi Manusia (Komnas HAM) dibentuk untuk membantu penegakan serta perlindungan hak asasi manusia di Indonesia. Jawabannya adalah Komnas HAM." },
                { q: "Dalam melaksanakan hak asasi manusia, setiap orang wajib menghormati hak asasi orang lain sebagaimana diatur dalam...", options: ["Pasal 28J ayat (1) UUD 1945", "Pasal 1 ayat (1) UUD 1945", "Pasal 33 ayat (3) UUD 1945"], a: 0, materi: "Pelaksanaan hak seseorang dibatasi oleh kewajiban untuk menghormati hak asasi orang lain demi ketertiban kehidupan bermasyarakat. Jawabannya adalah Pasal 28J ayat (1) UUD 1945." },
                { q: "Sanksi yang diterima seseorang apabila melanggar norma agama berupa...", options: ["Dosa dan balasan di akhirat", "Denda uang tunai", "Hukuman kurungan penjara"], a: 0, materi: "Norma agama bersumber dari wahyu Tuhan Yang Maha Esa sehingga pelanggarannya mendatangkan dosa dan balasan di akhirat kelak. Jawabannya adalah Dosa dan balasan di akhirat." },
                { q: "Contoh kewajiban warga negara dalam bidang keuangan negara untuk mendukung pembangunan nasional adalah...", options: ["Membayar pajak tepat waktu", "Menerima bantuan sosial", "Menggunakan fasilitas umum"], a: 0, materi: "Pajak merupakan kontribusi wajib warga negara yang digunakan pemerintah untuk membiayai pembangunan fasilitas publik dan kesejahteraan rakyat. Jawabannya adalah Membayar pajak tepat waktu." },
                { q: "Fakir miskin dan anak-anak yang terlantar dipelihara oleh negara tercantum dalam UUD 1945 pasal...", options: ["Pasal 34 ayat (1)", "Pasal 29 ayat (1)", "Pasal 32 ayat (1)"], a: 0, materi: "Pasal 34 ayat (1) UUD 1945 menegaskan tanggung jawab negara dalam memberikan perlindungan dan jaminan sosial bagi warga yang kurang mampu. Jawabannya adalah Pasal 34 ayat (1)." }
            ]

        }
    }
};

let currentCategory = '';      
let currentSubCategory = '';   
let currentLevel = 0;  
let currentQuestionIndex = 0;
let correctAnswers = 0;
let wrongAnswers = 0;
let initialScore = 0;
let isReplayLevel = false;

let quizProgress = {};   // { "kategori_sub": { level: 0, question: 1 } }

function loadQuizProgress() {
    try {
        quizProgress = JSON.parse(localStorage.getItem("quizProgress")) || {};
    } catch (e) {
        quizProgress = {};
    }
}

function saveQuizProgress() {
    try {
        localStorage.setItem("quizProgress", JSON.stringify(quizProgress));
    } catch (e) {}
}

function clearQuizProgress() {
    delete quizProgress[`${currentCategory}_${currentSubCategory}`];
    saveQuizProgress();
}

// Urutan tampilan opsi: berisi indeks asli dari data.options
let currentOptionOrder = [];

function shuffleOrder(length) {
    const order = Array.from({ length }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
}
// true jika level sudah pernah diselesaikan

const QUESTIONS_PER_LEVEL = 3;

// Menyimpan level tertinggi yang sudah terbuka
let unlockedLevels = {};        

// 1. Dipanggil saat tombol Mapel ditekan
function selectCategory(cat) {
    currentCategory = cat;

    if (!quizData[cat]) {
        console.error("Data mapel tidak ditemukan untuk key:", cat);
        return;
    }

    showSubCategoryMenu();
}

function showSubCategoryMenu() {
    const subjectData = quizData[currentCategory];
    if (!subjectData) return;

    const titleEl = document.getElementById('subcategory-title');
    if (titleEl) {
        titleEl.innerText = "Pilih Kategori: " + subjectData.name.toUpperCase();
    }

    const container = document.getElementById('subcategory-buttons');
    if (!container) return;
    container.innerHTML = '';

    for (let subCatName in subjectData.subCategories) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-level';
        btn.innerText = subCatName;
        btn.onclick = () => selectSubCategory(subCatName);
        container.appendChild(btn);
    }

    showScreen('subcategory-menu');
}

// 2. Dipanggil saat Sub-Kategori dipilih (Membuat tombol Level)
function selectSubCategory(subCatName) {

    currentSubCategory = subCatName;

    const questionsList =
        quizData[currentCategory].subCategories[subCatName];

    const progressKey =
        `${currentCategory}_${currentSubCategory}`;

    const maxUnlocked =
        Number(unlockedLevels[progressKey] ?? 0);

    const totalLevels = Math.ceil(
        questionsList.length / QUESTIONS_PER_LEVEL
    );

    document.getElementById('category-title').innerText =
        "Level: " + subCatName.toUpperCase();

    const btnContainer =
        document.getElementById('level-buttons');

    btnContainer.innerHTML = '';

    for (let index = 0; index < totalLevels; index++) {

        const btn = document.createElement('button');

        btn.className = 'btn btn-level';

        if (index <= maxUnlocked) {

            btn.innerText = "⭐ Level " + (index + 1);

            btn.disabled = false;

            btn.onclick = () => startQuiz(index);

        } else {

            btn.innerText = "🔒 Level " + (index + 1);

            btn.disabled = true;
        }

        btnContainer.appendChild(btn);
    }

    showScreen('level-menu');
}



// 3. Memulai Kuis (Menampilkan Skor Mapel Secara Langsung di Layar)
function startQuiz(levelIndex) {

    currentLevel = levelIndex;
    const saved = quizProgress[`${currentCategory}_${currentSubCategory}`];
currentQuestionIndex =
    (saved && saved.level === levelIndex) ? saved.question : 0;

    const progressKey = `${currentCategory}_${currentSubCategory}`;
    const maxUnlocked = Number(unlockedLevels[progressKey] ?? 0);

    // Level yang sudah terselesaikan = level berikutnya sudah terbuka
    isReplayLevel = maxUnlocked > levelIndex;

   if (levelIndex === 0 && currentQuestionIndex === 0) {
    correctAnswers = 0;
    wrongAnswers = 0;
    initialScore = totalScore;
}

    renderQuestion();
}

let currentAudio = null;
let questionSoundActive = false;
let questionSoundToken = 0;

function stopQuestionSound() {
    const wasActive = questionSoundActive;
    questionSoundActive = false;
    questionSoundToken++;               // batalkan callback suara lama

    if (currentAudio) {
        currentAudio.onended = null;
        currentAudio.onerror = null;
        currentAudio.pause();
        currentAudio = null;
    }
    if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
    }

    // Lanjutkan musik latar hanya jika tadi dijeda oleh suara soal
    if (wasActive && canPlayBGM()) {
        const bgmAudio = document.getElementById('bgm-audio');
        if (bgmAudio) {
            bgmAudio.volume = masterVolume;
            bgmAudio.play().catch(() => {});
        }
    }
    
}

let ttsVoices = [];
let currentUtterance = null;       // simpan referensi agar tidak hilang (bug Chrome)
const READ_OPTIONS = true;         // ubah ke false kalau opsi tidak perlu dibacakan

function loadVoices() {
    if ('speechSynthesis' in window) ttsVoices = speechSynthesis.getVoices();
}
if ('speechSynthesis' in window) {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
}

function pickVoice(lang) {
    const l = lang.toLowerCase();
    const prefix = l.slice(0, 2);
    return ttsVoices.find(v => v.lang.toLowerCase().replace('_', '-') === l)
        || ttsVoices.find(v => v.lang.toLowerCase().startsWith(prefix))
        || null;
}

function cleanForSpeech(text, lang) {
    let t = text;
    t = t.replace(/(\d)\.(?=\d{3}(\D|$))/g, '$1');      // 2.450 -> 2450
    if (lang === 'id-ID') {
        t = t.replace(/(\d),(\d)/g, '$1 koma $2');       // 2,5 -> 2 koma 5
        t = t.replace(/\s\+\s/g, ' tambah ')
             .replace(/\s-\s/g, ' kurang ')
             .replace(/\s[xX]\s/g, ' kali ')
             .replace(/\s:\s/g, ' bagi ')
             .replace(/=/g, ' sama dengan ')
             .replace(/1\/2/g, 'setengah')
             .replace(/cm2/g, 'cm kuadrat')
             .replace(/cm3/g, 'cm kubik');
    }
    t = t.replace(/\.\.\./g, lang === 'en-US' ? ' blank ' : ' titik titik ');
    return t;
}

function buildSpeechText(data, lang) {
    let text = cleanForSpeech(data.q, lang);
    if (READ_OPTIONS && Array.isArray(data.options)) {
        const opts = currentOptionOrder.map((origIdx, displayIdx) =>
            String.fromCharCode(65 + displayIdx) + '. ' +
            cleanForSpeech(data.options[origIdx], lang));
        text += '. ' + opts.join('. ');
    }
    return text;
}

function speakQuestion(data, finish) {
    if (!('speechSynthesis' in window)) {
        alert("Browser ini tidak mendukung pembaca soal.");
        finish();
        return;
    }

    const token = questionSoundToken;
    const lang = currentCategory === 'b_inggris' ? 'en-US' : 'id-ID';

    loadVoices();
    const u = new SpeechSynthesisUtterance(buildSpeechText(data, lang));
    u.lang = lang;
    const voice = pickVoice(lang);
    if (voice) u.voice = voice;
    u.volume = masterVolume;
    u.rate = 0.9;

    let done = false;
    const end = () => {
        if (done) return;
        done = true;
        finish();
    };
    u.onend = end;
    u.onerror = end;
    currentUtterance = u;

    setTimeout(() => {
        if (token !== questionSoundToken) return;
        speechSynthesis.resume();
        speechSynthesis.speak(u);
    }, 150);
}

function playQuestionSound(data) {
    stopQuestionSound();

    const token = questionSoundToken;
    const finish = () => {
        if (token !== questionSoundToken) return;
        stopQuestionSound();
    };

    // Jeda musik latar selama soal dibacakan
    questionSoundActive = true;
    const bgmAudio = document.getElementById('bgm-audio');
    if (bgmAudio) bgmAudio.pause();

    // Pakai TTS sebagai cadangan, hanya boleh jalan satu kali
    let ttsStarted = false;
    const useTTS = () => {
        if (ttsStarted || token !== questionSoundToken) return;
        ttsStarted = true;
        speakQuestion(data, finish);
    };

    if (data.audio) {
        currentAudio = new Audio(data.audio);
        currentAudio.volume = masterVolume;
        currentAudio.onended = finish;
        currentAudio.onerror = useTTS;
        currentAudio.play().catch(useTTS);
    } else {
        useTTS();
    }
}

function setText(id, text) {
    const el = document.getElementById(id);
    if (el) {
        el.innerText = text;
    } else {
        console.warn("Elemen tidak ditemukan di HTML:", id);
    }
}

function renderQuestion() {

    const questionsList =
        quizData[currentCategory].subCategories[currentSubCategory];

    const questionIndex =
        (currentLevel * 3) + currentQuestionIndex;

    const data = questionsList[questionIndex];

    if (!data) {
        console.error("Soal tidak ditemukan:", questionIndex);
        return;
    }

    setText('quiz-category-text',
    quizData[currentCategory].name + " > " + currentSubCategory);

setText('quiz-level-text',
    `Level ${currentLevel + 1} | Soal ${currentQuestionIndex + 1}/3` +
    (isReplayLevel ? " | 🔁 Latihan (tanpa poin)" : ""));

const questionTextEl = document.getElementById('question-text');
if (!questionTextEl) {
    console.error("Elemen #question-text tidak ada di HTML");
    return;
}
questionTextEl.innerText = data.q;

// Buat elemen gambar sekali saja, di bawah teks soal
let imgEl = document.getElementById('question-img');
if (!imgEl) {
    imgEl = document.createElement('img');
    imgEl.id = 'question-img';
    imgEl.alt = 'Gambar soal';
    imgEl.style.cssText =
        'display:none; max-width:100%; max-height:250px; margin:10px auto; border-radius:8px;';
    questionTextEl.insertAdjacentElement('beforebegin', imgEl);
}

// Tampilkan gambar kalau soal punya img, sembunyikan kalau tidak
if (data.img) {
    imgEl.onerror = function () {
        imgEl.style.display = 'none';
        console.warn("Gambar tidak ditemukan:", data.img);
    };
    imgEl.src = data.img;
    imgEl.style.display = 'block';
} else {
    imgEl.removeAttribute('src');
    imgEl.style.display = 'none';
}

// Tombol suara
// Tombol suara (selalu tampil)
let soundBtn = document.getElementById('question-sound-btn');
if (!soundBtn) {
    soundBtn = document.createElement('button');
    soundBtn.id = 'question-sound-btn';
    soundBtn.type = 'button';
    soundBtn.className = 'btn';
    soundBtn.textContent = '🔊 Dengarkan soal';
    soundBtn.style.cssText = 'margin:8px auto; display:block;';
    questionTextEl.insertAdjacentElement('afterend', soundBtn);
}
soundBtn.style.display = 'block';
soundBtn.onclick = () => playQuestionSound(data);

stopQuestionSound(); // hentikan suara soal sebelumnya
if (data.audio) {
    soundBtn.style.display = 'block';
    soundBtn.onclick = () => playQuestionSound(data);
} else {
    soundBtn.style.display = 'none';
    soundBtn.onclick = null;
}
soundBtn.onclick = () => playQuestionSound(data);

stopQuestionSound(); // hentikan suara soal sebelumnya

    const optionsContainer =
    document.getElementById('options-container');

optionsContainer.innerHTML = '';

currentOptionOrder = shuffleOrder(data.options.length);

currentOptionOrder.forEach((originalIdx, displayIdx) => {

    const btn = document.createElement("button");

    btn.type = "button";
    btn.className = "btn option-btn";
    btn.disabled = false;

    btn.textContent =
        String.fromCharCode(65 + displayIdx) + ". " + data.options[originalIdx];

    btn.onclick = function(event) {
        event.preventDefault();
        answerQuiz(displayIdx);
    };

    optionsContainer.appendChild(btn);
});

    updateQuizScore();

    quizProgress[`${currentCategory}_${currentSubCategory}`] = {
    level: currentLevel,
    question: currentQuestionIndex
};
saveQuizProgress();

    showScreen('quiz-screen');
}

// 4. Mengecek Jawaban, Menghitung Skor & Pengurangan saat Salah


function loadProgress() {
    try {
        const saved = localStorage.getItem("unlockedLevels");
        unlockedLevels = saved ? JSON.parse(saved) : {};

        if (!unlockedLevels || typeof unlockedLevels !== "object") {
            unlockedLevels = {};
        }
    } catch (error) {
        console.error("Gagal memuat progres:", error);
        unlockedLevels = {};
    }
}

function saveProgress() {
    try {
        localStorage.setItem(
            "unlockedLevels",
            JSON.stringify(unlockedLevels)
        );
    } catch (error) {
        console.error("Gagal menyimpan progres:", error);
    }
}



async function unlockNextLevel() {

    clearQuizProgress();

    const progressKey =
        `${currentCategory}_${currentSubCategory}`;

    const currentUnlocked =
        Number(unlockedLevels[progressKey] || 0);

    unlockedLevels[progressKey] = Math.max(
        currentUnlocked,
        currentLevel + 1
    );

    saveProgress();

    await updatePlayerScore();
}

function saveProgress() {
    try {
        localStorage.setItem(
            "unlockedLevels",
            JSON.stringify(unlockedLevels)
        );
    } catch (error) {
        console.error("Gagal menyimpan progres:", error);
    }
}

function resetAllLevels() {
    document.getElementById('reset-level-popup')
        .classList.add('show');
}

function closeResetLevel() {
    document.getElementById('reset-level-popup')
        .classList.remove('show');
}

function closeResetLevelSuccess() {
    document.getElementById("reset-level-success")
        .classList.remove("show");
}

function updateQuizScore() {
    const subjectScoreEl =
        document.getElementById('quiz-subject-score');

    const totalScoreEl =
        document.getElementById('quiz-total-score');

    if (subjectScoreEl) {
        subjectScoreEl.innerText =
            subjectScores[currentCategory];
    }

    if (totalScoreEl) {
        totalScoreEl.innerText = totalScore;
    }
}




function showSuccessPopup(callback) {
    nextQuizAction = callback;

    document.getElementById('success-popup')
        .classList.add('show');
}

function closeSuccessPopup() {
    document.getElementById('success-popup')
        .classList.remove('show');

    if (nextQuizAction) {
        const action = nextQuizAction;
        nextQuizAction = null;
        action();
    }
}

function closeWrongPopup() {

    const popup = document.getElementById("wrong-popup");
    if (popup) popup.classList.remove("show");

    const questionsList =
        quizData[currentCategory].subCategories[currentSubCategory];

    const questionIndex =
        (currentLevel * QUESTIONS_PER_LEVEL) + currentQuestionIndex;

    if (questionIndex === questionsList.length - 1) {
        unlockNextLevel();
        showFinalResult();
        return;
    }

    if (currentQuestionIndex === 2) {
        unlockNextLevel();
        selectSubCategory(currentSubCategory);
        return;
    }

    currentQuestionIndex++;
    renderQuestion();
}

function answerQuiz(selectedIndex) {

    stopQuestionSound();

    const questionsList =
        quizData[currentCategory].subCategories[currentSubCategory];

    const questionIndex =
        (currentLevel * QUESTIONS_PER_LEVEL) + currentQuestionIndex;

    const data = questionsList[questionIndex];

    if (!data) return;

    const buttons =
        document.querySelectorAll('#options-container button');

    buttons.forEach(btn => btn.disabled = true);

    const selectedOriginal = currentOptionOrder[selectedIndex];

if (selectedOriginal === data.a) {

        correctAnswers++;
        playSound("correct");

        // Poin hanya bertambah jika level belum pernah diselesaikan
        if (!isReplayLevel) {
            totalScore += 10;
            subjectScores[currentCategory] += 10;
            updateQuizScore();
            updatePlayerScore();
        }

        if (
            currentQuestionIndex === 2 ||
            questionIndex === questionsList.length - 1
        ) {

            unlockNextLevel();

            showSuccessPopup(() => {
                const nextLevel = currentLevel + 1;

                if (nextLevel * QUESTIONS_PER_LEVEL < questionsList.length) {
                     selectSubCategory(currentSubCategory);
                } else {
                    showFinalResult();
                }
            });

        } else {

            setTimeout(() => playSfx('levelup'), 450);   // tambahkan ini

            showSuccessPopup(() => {
                currentQuestionIndex++;
                renderQuestion();
            });
        }

    } else {

        wrongAnswers++;
        playSound("wrong");

        // Pengurangan poin juga hanya berlaku di level baru
        if (!isReplayLevel) {
            totalScore -= 5;
            subjectScores[currentCategory] -= 5;
            updateQuizScore();
            updatePlayerScore();
        }

        showWrongPopup(data);
    }
}

function showWrongPopup(data) {

    document.getElementById("correction-question").textContent = data.q;

   document.getElementById("correction-answer").textContent =
    String.fromCharCode(65 + currentOptionOrder.indexOf(data.a)) + ". " + data.options[data.a];

    document.getElementById("correction-material").textContent =
        data.materi ||
        "Pelajari kembali materi terkait soal ini agar lebih memahami jawaban yang benar.";

    document.getElementById("wrong-popup").classList.add("show");
}

function showFinalResult() {
    playSfx('finish');   // tambahkan ini

    const questionsList =
        quizData[currentCategory].subCategories[currentSubCategory];

    const totalQuestions = questionsList.length;

    const percentage = Math.round(
        (correctAnswers / totalQuestions) * 100
    );

    const scoreObtained = totalScore - initialScore;

    document.getElementById("final-subject").textContent =
        quizData[currentCategory].name;
    document.getElementById("final-category").textContent =
        currentSubCategory;
    document.getElementById("final-total").textContent =
        totalQuestions;
    document.getElementById("final-correct").textContent =
        correctAnswers;
    document.getElementById("final-wrong").textContent =
        wrongAnswers;
    document.getElementById("final-percentage").textContent =
        percentage;
    document.getElementById("final-points").textContent =
        scoreObtained;

    document.getElementById("final-result-popup")
        .classList.add("show");
}

function closeFinalResult() {
    document.getElementById("final-result-popup")
        .classList.remove("show");

    showScreen("main-menu");
}

function showCorrectionPopup(data) {

    document.getElementById(
        "correction-question"
    ).textContent = data.q;

    document.getElementById(
        "correction-answer"
    ).textContent =
        String.fromCharCode(65 + data.a) +
        ". " + data.options[data.a];

    document.getElementById(
        "correction-material"
    ).textContent =
        data.materi ||
        "Pelajari kembali materi tentang soal ini agar lebih memahami jawaban yang benar.";

    document.getElementById(
        "correction-popup"
    ).classList.add("show");
}

function closeCorrectionPopup() {

    document.getElementById("correction-popup")
        .classList.remove("show");

    const questionsList =
        quizData[currentCategory].subCategories[currentSubCategory];

    const questionIndex =
        (currentLevel * 3) + currentQuestionIndex;

    if (questionIndex === questionsList.length - 1) {

        showFinalResult();

    } else if (currentQuestionIndex === 2) {

        showSubCategoryMenu();
        showScreen("level-menu");

    } else {

        currentQuestionIndex++;

        renderQuestion();

        // Aktifkan kembali tombol jawaban
        document.querySelectorAll("#options-container button")
            .forEach(btn => btn.disabled = false);
    }
}

// ==================================
// INISIALISASI GAME
// ==================================

document.addEventListener("DOMContentLoaded", async function () {

    loadProgress();

    showScreen("player-screen");

    await initializeOnlineGame();

});


document.addEventListener('click', function (e) {
    const btn = e.target.closest('button');
    // tombol pilihan jawaban dilewati, karena sudah punya suara benar/salah
    if (btn && !btn.classList.contains('option-btn')) {
        playSfx('click');
    }
});


// Memuat progres lokal
loadProgress();
loadQuizProgress();
// Jangan langsung membuka kategori.
// Tampilkan halaman identitas terlebih dahulu.
showScreen("player-screen");

// Persiapkan Firebase di belakang layar.
initializeOnlineGame();
