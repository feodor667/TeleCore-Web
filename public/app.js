const $ = (id) => document.getElementById(id);
let activeId = null;
let allDialogs = [];

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Request failed");
    error.data = data;
    throw error;
  }
  return data;
}
function showError(message) { $("auth-error").textContent = message || ""; }

async function boot() {
  try {
    const status = await api("/api/status");
    if (status.loggedIn) await showApp();
  } catch {}
}
async function showApp() {
  $("auth").classList.add("hidden");
  $("app").classList.remove("hidden");
  const me = await api("/api/me");
  $("profile").textContent = `${me.firstName} ${me.lastName} ${me.username ? "· @" + me.username : ""}`.trim();
  await loadDialogs();
}
function initials(title) {
  return (title || "?").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
}
async function loadDialogs() {
  allDialogs = await api("/api/dialogs");
  $("chat-count").textContent = allDialogs.length;
  renderDialogs(allDialogs);
}
function renderDialogs(items) {
  $("dialogs").innerHTML = "";
  items.forEach(d => {
    const button = document.createElement("button");
    button.className = "dialog" + (String(d.id) === activeId ? " active" : "");
    const avatar = document.createElement("div"); avatar.className = "avatar"; avatar.textContent = initials(d.title);
    const info = document.createElement("div"); info.className = "dialog-info";
    const title = document.createElement("b"); title.textContent = d.title;
    const preview = document.createElement("small"); preview.textContent = d.lastMessage || (d.isChannel ? "Канал" : d.isGroup ? "Группа" : "Личный чат");
    info.append(title, preview); button.append(avatar, info);
    if (d.unreadCount) { const badge = document.createElement("span"); badge.className = "unread"; badge.textContent = d.unreadCount; button.append(badge); }
    button.addEventListener("click", () => openChat(d));
    $("dialogs").append(button);
  });
}
async function openChat(dialog) {
  activeId = String(dialog.id);
  $("empty").classList.add("hidden");
  $("conversation").classList.remove("hidden");
  $("chat-title").textContent = dialog.title;
  $("chat-avatar").textContent = initials(dialog.title);
  $("app").classList.add("chat-open");
  renderDialogs(allDialogs);
  await loadMessages();
}
function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
}
async function loadMessages() {
  if (!activeId) return;
  const messages = await api("/api/messages/" + encodeURIComponent(activeId));
  $("messages").innerHTML = "";
  messages.forEach(m => {
    const bubble = document.createElement("div");
    bubble.className = "bubble" + (m.outgoing ? " out" : "");
    const body = document.createElement("div"); body.textContent = m.text || (m.text === "" ? " " : "[Медиа-сообщение]");
    const time = document.createElement("time"); time.textContent = formatDate(m.date);
    bubble.append(body,time); $("messages").append(bubble);
  });
  $("messages").scrollTop = $("messages").scrollHeight;
}

$("phone-form").addEventListener("submit", async e => {
  e.preventDefault(); showError("");
  try {
    await api("/api/auth/send-code", {method:"POST",body:JSON.stringify({phoneNumber:$("phone").value.replace(/\s/g,"")})});
    $("phone-form").classList.add("hidden"); $("code-form").classList.remove("hidden");
    $("auth-note").textContent = "Введите код, который Telegram отправил в приложение или другим доступным способом.";
  } catch(err) { showError(err.message); }
});
$("code-form").addEventListener("submit", async e => {
  e.preventDefault(); showError("");
  try {
    await api("/api/auth/sign-in", {method:"POST",body:JSON.stringify({code:$("code").value})});
    await showApp();
  } catch(err) {
    if (err.data && err.data.needsPassword) {
      $("code-form").classList.add("hidden"); $("password-form").classList.remove("hidden");
    } else showError(err.message);
  }
});
$("password-form").addEventListener("submit", async e => {
  e.preventDefault(); showError("");
  try {
    await api("/api/auth/password", {method:"POST",body:JSON.stringify({password:$("password").value})});
    $("password").value = ""; await showApp();
  } catch(err) { showError(err.message); }
});
$("send-form").addEventListener("submit", async e => {
  e.preventDefault();
  const text = $("message-input").value.trim();
  if (!text || !activeId) return;
  try {
    await api("/api/messages/" + encodeURIComponent(activeId), {method:"POST",body:JSON.stringify({text})});
    $("message-input").value = ""; await loadMessages();
  } catch(err) { alert(err.message); }
});
$("search").addEventListener("input", e => {
  const q = e.target.value.toLowerCase();
  renderDialogs(allDialogs.filter(d => d.title.toLowerCase().includes(q)));
});
$("logout").addEventListener("click", async () => {
  if (!confirm("Выйти из TeleCore Web?")) return;
  await api("/api/logout", {method:"POST"});
  location.reload();
});
$("back").addEventListener("click", () => $("app").classList.remove("chat-open"));
boot();
