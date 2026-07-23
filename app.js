// ============================================
// OUR NOOK — app logic
// ============================================

const $ = (id) => document.getElementById(id);

let roomCode = null;
let unsubscribe = null;
let activeTab = "write";
let selectedNoteColor = "rose";
let brushSize = 3;
let brushColor = "#4A3F35";

const NOTE_COLORS = ["rose", "sage", "mustard", "sky", "lilac"];

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.add("hidden"), 2200);
}

function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I ambiguity
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// ---------- Auth + room bootstrap ----------

function init() {
  auth.signInAnonymously().catch((e) => {
    console.error(e);
    showToast("Couldn't connect — check your Firebase config");
  });

  auth.onAuthStateChanged((user) => {
    if (!user) return;

    const urlParams = new URLSearchParams(window.location.search);
    const urlRoom = urlParams.get("room");
    const savedRoom = localStorage.getItem("snoopyHQRoom");

    if (urlRoom) {
      joinRoom(urlRoom.toUpperCase(), true);
    } else if (savedRoom) {
      joinRoom(savedRoom, false);
    } else {
      $("onboard").classList.remove("hidden");
    }
  });
}

async function createRoom() {
  const code = makeRoomCode();
  await db.collection("rooms").doc(code).set({ createdAt: firebase.firestore.FieldValue.serverTimestamp() });
  localStorage.setItem("snoopyHQRoom", code);
  enterApp(code);
  showToast(`HQ created — code ${code}`);
}

async function joinRoom(code, fromLink) {
  const doc = await db.collection("rooms").doc(code).get();
  if (!doc.exists) {
    if (fromLink) {
      // link pointed at a room that doesn't exist yet — create it so the invite still works
      await db.collection("rooms").doc(code).set({ createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    } else {
      showToast("Couldn't find that HQ — check the code");
      $("onboard").classList.remove("hidden");
      return;
    }
  }
  localStorage.setItem("snoopyHQRoom", code);
  enterApp(code);
}

function leaveRoom() {
  localStorage.removeItem("snoopyHQRoom");
  if (unsubscribe) unsubscribe();
  window.location.href = window.location.pathname;
}

function enterApp(code) {
  roomCode = code;
  $("onboard").classList.add("hidden");
  $("app").classList.remove("hidden");
  listenToNotes();
}

// ---------- Board ----------

function listenToNotes() {
  if (unsubscribe) unsubscribe();
  unsubscribe = db.collection("rooms").doc(roomCode).collection("notes")
    .orderBy("createdAt", "desc")
    .onSnapshot((snap) => {
      const board = $("board");
      const empty = $("boardEmpty");
      board.innerHTML = "";
      if (snap.empty) {
        empty.classList.remove("hidden");
        return;
      }
      empty.classList.add("hidden");
      snap.forEach((doc) => board.appendChild(renderNote(doc.id, doc.data())));
    }, (err) => {
      console.error(err);
      showToast("Connection issue — check your Firebase rules");
    });
}

function renderNote(id, data) {
  const el = document.createElement("div");
  el.className = `note color-${data.color || "rose"}`;
  const when = data.createdAt && data.createdAt.toDate ? formatWhen(data.createdAt.toDate()) : "just now";

  let bodyHtml = "";
  if (data.type === "doodle") {
    bodyHtml = `<img class="note-doodle" src="${data.image}" alt="doodle" />`;
  } else {
    bodyHtml = `<div class="note-text"></div>`;
  }

  el.innerHTML = `
    <div class="tape"></div>
    ${bodyHtml}
    <div class="note-meta"><span>${when}</span><button class="note-del" title="Remove">✕</button></div>
  `;

  if (data.type !== "doodle") {
    el.querySelector(".note-text").textContent = data.text || "";
  }

  el.querySelector(".note-del").addEventListener("click", async () => {
    await db.collection("rooms").doc(roomCode).collection("notes").doc(id).delete();
  });

  return el;
}

function formatWhen(date) {
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

// ---------- Composer ----------

function openComposer() {
  $("overlay").classList.remove("hidden");
  setTab("write");
  $("noteText").value = "";
  $("noteText").focus();
  clearCanvas();
}

function closeComposer() {
  $("overlay").classList.add("hidden");
}

function setTab(tab) {
  activeTab = tab;
  $("tabWrite").classList.toggle("active", tab === "write");
  $("tabDraw").classList.toggle("active", tab === "draw");
  $("paneWrite").classList.toggle("hidden", tab !== "write");
  $("paneDraw").classList.toggle("hidden", tab !== "draw");
}

async function saveNote() {
  $("btnSave").disabled = true;
  try {
    if (activeTab === "write") {
      const text = $("noteText").value.trim();
      if (!text) { $("btnSave").disabled = false; return; }
      await db.collection("rooms").doc(roomCode).collection("notes").add({
        type: "text",
        text,
        color: selectedNoteColor,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } else {
      if (!canvasHasContent()) { $("btnSave").disabled = false; return; }
      const dataUrl = canvas.toDataURL("image/png", 0.8);
      await db.collection("rooms").doc(roomCode).collection("notes").add({
        type: "doodle",
        image: dataUrl,
        color: selectedNoteColor,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
    closeComposer();
  } catch (e) {
    console.error(e);
    showToast("Couldn't save — try again");
  }
  $("btnSave").disabled = false;
}

// ---------- Drawing canvas ----------

let canvas, ctx, drawing = false, strokes = [], currentStroke = null;

function initCanvas() {
  canvas = $("drawCanvas");
  ctx = canvas.getContext("2d");
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const point = e.touches ? e.touches[0] : e;
    return { x: (point.clientX - rect.left) * scaleX, y: (point.clientY - rect.top) * scaleY };
  };

  const start = (e) => {
    e.preventDefault();
    drawing = true;
    const p = getPos(e);
    currentStroke = { color: brushColor, size: brushSize, points: [p] };
    strokes.push(currentStroke);
  };
  const move = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = getPos(e);
    currentStroke.points.push(p);
    redrawCanvas();
  };
  const end = () => { drawing = false; currentStroke = null; };

  canvas.addEventListener("mousedown", start);
  canvas.addEventListener("mousemove", move);
  window.addEventListener("mouseup", end);
  canvas.addEventListener("touchstart", start, { passive: false });
  canvas.addEventListener("touchmove", move, { passive: false });
  canvas.addEventListener("touchend", end);
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = 480;
  canvas.height = 360;
  redrawCanvas();
}

function redrawCanvas() {
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  strokes.forEach((s) => {
    if (s.points.length < 2) {
      // dot
      ctx.beginPath();
      ctx.fillStyle = s.color;
      ctx.arc(s.points[0].x, s.points[0].y, s.size / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
    ctx.stroke();
  });
}

function clearCanvas() {
  strokes = [];
  if (ctx) redrawCanvas();
}

function undoStroke() {
  strokes.pop();
  redrawCanvas();
}

function canvasHasContent() {
  return strokes.length > 0;
}

// ---------- Wire up UI ----------

document.addEventListener("DOMContentLoaded", () => {
  initCanvas();
  init();

  $("btnCreate").addEventListener("click", createRoom);
  $("btnShowJoin").addEventListener("click", () => $("joinRow").classList.remove("hidden"));
  $("btnJoin").addEventListener("click", () => {
    const code = $("joinCode").value.trim().toUpperCase();
    if (code.length === 6) joinRoom(code, false);
    else showToast("Codes are 6 characters");
  });

  $("fab").addEventListener("click", openComposer);
  $("btnCancel").addEventListener("click", closeComposer);
  $("btnSave").addEventListener("click", saveNote);
  $("overlay").addEventListener("click", (e) => { if (e.target.id === "overlay") closeComposer(); });

  $("tabWrite").addEventListener("click", () => setTab("write"));
  $("tabDraw").addEventListener("click", () => setTab("draw"));

  document.querySelectorAll(".swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      document.querySelectorAll(".swatch").forEach((s) => s.classList.remove("selected"));
      sw.classList.add("selected");
      selectedNoteColor = sw.dataset.color;
    });
  });

  document.querySelectorAll(".brush-dot").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".brush-dot").forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      brushSize = parseInt(b.dataset.brush, 10);
    });
  });

  $("brushColor").addEventListener("input", (e) => { brushColor = e.target.value; });
  $("btnUndo").addEventListener("click", undoStroke);
  $("btnClear").addEventListener("click", clearCanvas);

  $("btnLeave").addEventListener("click", () => {
    if (confirm("Leave this HQ on this device? You can rejoin anytime with the code.")) leaveRoom();
  });

  $("btnShare").addEventListener("click", async () => {
    const link = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    if (navigator.share) {
      try { await navigator.share({ title: "Join our HQ", text: "Join our shared HQ 🌿", url: link }); }
      catch (e) { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(link);
      showToast("Invite link copied!");
    }
  });

  // register service worker for installability
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
});
