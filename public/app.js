const $ = (s) => document.querySelector(s);
const form = $("#chatForm"), input = $("#prompt"), messagesEl = $("#messages"), welcome = $("#welcome");
let messages = [], conversations = JSON.parse(localStorage.getItem("savane_history") || "[]"), selectedImage = null, busy = false;

function renderHistory() {
  const box = $("#history");
  box.innerHTML = conversations.length ? "" : '<p class="empty-history">Tes conversations apparaîtront ici.</p>';
  conversations.slice().reverse().forEach((c, index) => {
    const b = document.createElement("button"); b.className = "history-item"; b.textContent = c.title || "Conversation";
    b.addEventListener("click", () => { messages = c.messages || []; renderMessages(); welcome.hidden = messages.length > 0; $("#sidebar").classList.remove("open"); });
    box.appendChild(b);
  });
}
function saveConversation() {
  if (!messages.length) return;
  const first = messages.find(m => m.role === "user");
  const item = { title: (first?.content || "Nouvelle conversation").slice(0, 38), messages: messages.slice(-40), updated: Date.now() };
  const existing = conversations.findIndex(c => c.updated === window.currentConversation);
  if (existing >= 0) conversations[existing] = item; else conversations.push(item);
  window.currentConversation = item.updated;
  conversations = conversations.slice(-30); localStorage.setItem("savane_history", JSON.stringify(conversations)); renderHistory();
}
function renderMessages() {
  messagesEl.innerHTML = "";
  messages.forEach(m => {
    const row = document.createElement("div"); row.className = "message " + (m.role === "user" ? "user" : "assistant");
    const avatar = document.createElement("div"); avatar.className = "message-avatar"; avatar.textContent = m.role === "user" ? "M" : "S";
    const bubble = document.createElement("div"); bubble.className = "bubble";
    if (m.imageUrl) { const img = document.createElement("img"); img.src = m.imageUrl; img.alt = "Image jointe"; bubble.appendChild(img); }
    const text = document.createElement("div"); text.textContent = m.content; bubble.appendChild(text);
    row.append(avatar, bubble); messagesEl.appendChild(row);
  });
  $("#conversation").scrollTop = $("#conversation").scrollHeight;
}
function addMessage(role, content, imageUrl) { messages.push({ role, content, imageUrl }); renderMessages(); }
async function sendMessage(text) {
  if (busy || (!text.trim() && !selectedImage)) return;
  busy = true; $("#sendBtn").disabled = true; welcome.hidden = true;
  const imageForApi = selectedImage ? { mimeType: selectedImage.mimeType, data: selectedImage.data } : null;
  addMessage("user", text.trim() || "Que vois-tu sur cette image ?", selectedImage?.url);
  const historyForApi = messages.filter(m => !m.imageUrl).map(m => ({ role: m.role, content: m.content }));
  if (imageForApi && historyForApi.length) historyForApi[historyForApi.length - 1].content += " ";
  const typing = document.createElement("div"); typing.className = "message"; typing.innerHTML = '<div class="message-avatar">S</div><div class="bubble typing">SAVANÉ IA réfléchit…</div>'; messagesEl.appendChild(typing);
  const imageSnapshot = imageForApi; selectedImage = null; $("#imagePreview").hidden = true; $("#imageInput").value = "";
  try {
    const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: historyForApi, image: imageSnapshot }) });
    const data = await response.json(); typing.remove();
    if (!response.ok) throw new Error(data.error || "Erreur de connexion.");
    addMessage("assistant", data.answer); saveConversation();
  } catch (e) { typing.remove(); addMessage("assistant", "⚠️ " + e.message); }
  finally { busy = false; $("#sendBtn").disabled = false; input.focus(); }
}
form.addEventListener("submit", e => { e.preventDefault(); const value = input.value; input.value = ""; input.style.height = "auto"; sendMessage(value); });
input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 150) + "px"; });
input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
document.querySelectorAll(".suggestion").forEach(b => b.addEventListener("click", () => sendMessage(b.dataset.prompt)));
$("#newChat").addEventListener("click", () => { messages = []; window.currentConversation = null; renderMessages(); welcome.hidden = false; $("#sidebar").classList.remove("open"); input.focus(); });
$("#clearChat").addEventListener("click", () => { messages = []; window.currentConversation = null; renderMessages(); welcome.hidden = false; });
$("#menuToggle").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
$("#themeToggle").addEventListener("click", () => { document.body.classList.toggle("light"); localStorage.setItem("savane_theme", document.body.classList.contains("light") ? "light" : "dark"); });
if (localStorage.getItem("savane_theme") === "light") document.body.classList.add("light");
$("#attachBtn").addEventListener("click", () => $("#imageInput").click());
$("#imageInput").addEventListener("change", async e => {
  const file = e.target.files[0]; if (!file) return;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) { alert("Choisis une image PNG, JPG ou WEBP de moins de 5 Mo."); e.target.value = ""; return; }
  const data = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); });
  selectedImage = { mimeType: file.type, data: data.split(",")[1], url: data };
  $("#imageName").textContent = "Image prête : " + file.name; $("#imagePreview").hidden = false;
});
$("#removeImage").addEventListener("click", () => { selectedImage = null; $("#imagePreview").hidden = true; $("#imageInput").value = ""; });
renderHistory();
