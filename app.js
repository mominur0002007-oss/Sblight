/* STUDIO BLACK LIGHT — app.js (SPA, hash routing) */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, addDoc, getDoc, getDocs, query, where, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = { apiKey:"AIzaSyBFGyn7umKJxiDmCawQwbPPhNfuU7RdC3g", authDomain:"sblight.firebaseapp.com", projectId:"sblight", storageBucket:"sblight.firebasestorage.app", messagingSenderId:"282434849415", appId:"1:282434849415:web:6f0ab3491f8edb79d9c622" };
const app = initializeApp(firebaseConfig);
const auth = getAuth(app), db = getFirestore(app);
const ADMIN_EMAIL = "admin@sblight.com";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const T = () => SBL.TITLES;
let profile = null, anilistCache = null, pageSize = 8, shown = 8;

function toast(t){ const e=$("toast"); e.textContent=t; e.style.display="block"; setTimeout(()=>e.style.display="none",3200); }
function wlIds(){ try{ return JSON.parse(localStorage.getItem("sbl_watchlist")||"[]"); }catch(e){ return []; } }
function inWl(id){ return wlIds().includes(id); }
async function toggleWl(id){
  let l = wlIds();
  l = l.includes(id) ? l.filter(x=>x!==id) : [...l, id];
  localStorage.setItem("sbl_watchlist", JSON.stringify(l));
  if(profile){ try{ await setDoc(doc(db,"watchlists",profile.uid), {ids:l, updatedAt:serverTimestamp()}, {merge:true}); }catch(e){} }
  toast(l.includes(id) ? "Watchlist-এ যোগ হয়েছে" : "Watchlist থেকে সরানো হয়েছে");
  route();
}
function typeLabel(t){ return t==="movie"?"Cinema":t==="anime"?"Anime":"Series"; }
function cell(t, i){
  return `<article class="tcell" onclick="location.hash='#/title/${t.id}'" tabindex="0" role="link" aria-label="${esc(t.title)}">
    <span class="no">${String(i+1).padStart(2,"0")} — ${typeLabel(t.type)}</span>
    <h3>${esc(t.title)}</h3>
    <span class="sub">${t.year} · ${esc(t.director)}</span>
    <span class="score">SBL ★ ${t.rating.toFixed(1)} / 10</span>
    <span class="genres">${t.genres.map(esc).join(" · ")}</span>
    <span class="row-end"><button class="btn ghost small" onclick="event.stopPropagation();SBLApp.toggleWl('${t.id}')">${inWl(t.id)?"✓ Watchlist":"＋ Watchlist"}</button></span>
  </article>`;
}
function grid(list, start=0, end=shown){ return `<div class="tgrid">${list.slice(start,end).map((t,i)=>cell(t,start+i)).join("")}</div>`; }
function loadMoreBtn(list){
  return list.length > shown ? `<div style="margin-top:24px"><button class="btn ghost" onclick="SBLApp.more()">Load more (${list.length - shown} remaining)</button></div>` : "";
}
window.SBLApp = { toggleWl, more(){ shown += 8; if(currentList) applyList(currentList); else if($("searchOut")) applySearch(); else route(); }, closeAuth(){ $("authModal").classList.remove("open"); }, openAuth(tab){ showAuthTab(tab||"login"); $("authModal").classList.add("open"); }, setFilter(){ if(currentList) applyList(currentList); else if($("searchOut")) applySearch(); else route(); } };

/* ---------- views ---------- */
function viewHome(){
  const f = T().find(t=>t.featured && t.type==="movie") || T()[0];
  const trending = T().filter(t=>t.trending);
  const anime = T().filter(t=>t.type==="anime");
  const series = T().filter(t=>t.type==="series");
  const picks = T().filter(t=>t.editorsPick);
  const arts = SBL.ARTICLES.slice(0,3);
  return `
  <section class="hero">
    <div>
      <p class="kicker"><b>Featured story</b> · Cinema</p>
      <h1>${esc(f.title)}: the desert epic that trusted the audience</h1>
      <p class="lede">${esc(f.overview)}</p>
      <p class="meta"><b>SBL ★ ${f.rating.toFixed(1)}</b> &nbsp; ${f.year} &nbsp;·&nbsp; Directed by ${esc(f.director)}</p>
      <div class="cta"><a class="btn" href="#/title/${f.id}">Read the review</a><a class="btn ghost" href="#/cinema">All cinema</a></div>
    </div>
    <div class="hero-fig"><div><div class="cap">“Stories deserve the spotlight.”</div><small>Studio Black Light · Est. 2026</small></div></div>
  </section>
  <section class="block"><div class="sec-head"><h2>Trending now</h2><a href="#/search">Browse all →</a></div>${grid(trending,0,4)}</section>
  <section class="block"><div class="sec-head"><h2>Latest from the editors</h2><a href="#/editorial">All articles →</a></div>
    <div class="feat">${arts.map(a=>`<article onclick="location.hash='#/article/${a.id}'" style="cursor:pointer"><p class="kicker">${esc(a.cat)} · ${esc(a.date)}</p><h3>${esc(a.title)}</h3><p>${esc(a.excerpt)}</p><p class="by">${esc(a.author)} · ${esc(a.read)}</p></article>`).join("")}</div></section>
  <section class="block"><div class="sec-head"><h2>Popular anime</h2><a href="#/anime">All anime →</a></div>${grid(anime,0,4)}</section>
  <section class="block"><div class="sec-head"><h2>Featured series</h2><a href="#/series">All series →</a></div>${grid(series,0,4)}</section>
  <section class="block"><div class="sec-head"><h2>Editor's picks</h2><a href="#/search">Browse all →</a></div>${grid(picks,0,4)}</section>`;
}
function listView(title, kicker, items, withFilters){
  const genres = [...new Set(items.flatMap(t=>t.genres))].sort();
  return `<section class="block"><p class="kicker">${esc(kicker)}</p><h2 style="font-family:var(--serif);font-weight:500;font-size:40px;margin:10px 0 24px">${esc(title)}</h2>
  ${withFilters ? `<div class="filters">
    <select id="f-genre" onchange="SBLApp.setFilter()"><option value="">All genres</option>${genres.map(g=>`<option>${esc(g)}</option>`).join("")}</select>
    <select id="f-sort" onchange="SBLApp.setFilter()"><option value="rating">Highest rated</option><option value="year">Newest first</option><option value="az">Title A–Z</option></select>
    <input id="f-q" placeholder="Search within this section…" style="max-width:240px" oninput="SBLApp.setFilter()">
  </div><div id="listOut"></div>` : grid(items)}
  </section>`;
}
function applyList(items){
  const g = $("f-genre")?.value || "", s = $("f-sort")?.value || "rating", q = ($("f-q")?.value || "").toLowerCase();
  let list = items.filter(t => (!g || t.genres.includes(g)) && (!q || (t.title+" "+t.alt+" "+t.genres.join(" ")).toLowerCase().includes(q)));
  if(s==="rating") list.sort((a,b)=>b.rating-a.rating);
  if(s==="year") list.sort((a,b)=>b.year-a.year);
  if(s==="az") list.sort((a,b)=>a.title.localeCompare(b.title));
  const out = $("listOut"); if(!out) return;
  out.innerHTML = list.length ? grid(list,0,shown) + loadMoreBtn(list) : "<p style='color:var(--mut)'>Nothing matches those filters.</p>";
}
function viewTitle(id){
  const t = T().find(x=>x.id===id); if(!t) return viewHome();
  const related = T().filter(x=>x.id!==id && (x.type===t.type || x.genres.some(g=>t.genres.includes(g)))).slice(0,4);
  return `<section class="detail-head">
    <div class="poster-box" aria-label="Poster for ${esc(t.title)}">🎬</div>
    <div><p class="kicker">${typeLabel(t.type)} · ${t.year}</p>
    <h1>${esc(t.title)}</h1>
    <p style="color:var(--mut)">${esc(t.alt)}</p>
    <p class="facts"><b>SBL ★ ${t.rating.toFixed(1)} / 10</b> — SBL editorial score &nbsp;·&nbsp; ${t.year} &nbsp;·&nbsp; ${t.genres.map(esc).join(", ")}</p>
    <div class="chiprow">${t.genres.map(g=>`<span class="chip">${esc(g)}</span>`).join("")}</div>
    <p class="ov">${esc(t.overview)}</p>
    <p class="facts">Directed / created by <b>${esc(t.director)}</b><br>Cast: ${t.cast.map(esc).join(", ")}</p>
    <div class="cta" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px">
      <button class="btn" onclick="SBLApp.toggleWl('${t.id}')">${inWl(t.id)?"✓ In watchlist":"＋ Add to watchlist"}</button>
      <button class="btn ghost" onclick="SBLApp.openAuth('signup')">Sign up to bookmark</button>
    </div>
    <p class="note">Trailer: search “${esc(t.title)} official trailer” on YouTube — trailers are hosted by their rights holders, not by SBL.</p></div>
  </section>
  <section class="block"><div class="sec-head"><h2>Related</h2></div>${grid(related,0,4)}</section>`;
}
function viewArticle(id){
  const a = SBL.ARTICLES.find(x=>x.id===id); if(!a) return viewEditorial();
  return `<article class="prose"><p class="kicker">${esc(a.cat)} · ${esc(a.date)}</p>
  <h1 style="font-family:var(--serif);font-weight:500;font-size:clamp(32px,4.6vw,48px);line-height:1.15;margin:12px 0">${esc(a.title)}</h1>
  <p style="color:var(--mut)">${esc(a.author)} · ${esc(a.read)}</p>
  ${a.body.map(p=>`<p>${esc(p)}</p>`).join("")}
  <p><a href="#/editorial">← Back to Editorial</a></p></article>`;
}
function viewEditorial(){
  return `<section class="block"><p class="kicker">Editorial / Blog</p><h2 style="font-family:var(--serif);font-weight:500;font-size:40px;margin:10px 0 24px">Notes on cinema, anime &amp; television</h2>
  <div class="feat">${SBL.ARTICLES.map(a=>`<article onclick="location.hash='#/article/${a.id}'" style="cursor:pointer"><p class="kicker">${esc(a.cat)} · ${esc(a.date)}</p><h3>${esc(a.title)}</h3><p>${esc(a.excerpt)}</p><p class="by">${esc(a.author)} · ${esc(a.read)}</p></article>`).join("")}</div></section>`;
}
function viewSearch(){
  const params = new URLSearchParams(location.hash.split("?")[1]||"");
  const q = (params.get("q")||"").toLowerCase();
  return `<section class="block"><p class="kicker">Search</p><h2 style="font-family:var(--serif);font-weight:500;font-size:40px;margin:10px 0 24px">Search the archive</h2>
  <div class="filters"><input id="sq" style="max-width:420px" placeholder="Title, genre or category…" value="${esc(params.get("q")||"")}" oninput="SBLApp.setFilter()">
  <select id="sq-type" onchange="SBLApp.setFilter()"><option value="">All types</option><option value="movie">Cinema</option><option value="anime">Anime</option><option value="series">Series</option></select></div>
  <div id="searchOut"></div></section>`;
}
function applySearch(){
  const q = ($("sq")?.value || "").toLowerCase(), ty = $("sq-type")?.value || "";
  const list = T().filter(t => (!ty || t.type===ty) && (!q || (t.title+" "+t.alt+" "+t.genres.join(" ")+" "+typeLabel(t.type)).toLowerCase().includes(q)));
  const out = $("searchOut"); if(!out) return;
  out.innerHTML = list.length ? `<p style="color:var(--mut);margin-bottom:16px">${list.length} result${list.length>1?"s":""}</p>` + grid(list,0,shown) + loadMoreBtn(list) : "<p style='color:var(--mut)'>No results. Try a title, a genre (e.g. Drama) or a category (Cinema, Anime, Series).</p>";
}
async function viewAnime(){
  let html = listView("Anime","Discovery · AniList", T().filter(t=>t.type==="anime"), false);
  html += `<section class="block"><div class="sec-head"><h2>Live from AniList</h2><span class="kicker">Trending anime, via AniList API</span></div><div id="anilistOut"><p style="color:var(--mut)">Loading trending anime…</p></div></section>`;
  setTimeout(loadAnilist, 0);
  return html;
}
async function loadAnilist(){
  const out = $("anilistOut"); if(!out) return;
  try{
    const res = await fetch("https://graphql.anilist.co", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({query:`{ Page(perPage: 8){ media(type: ANIME, sort: TRENDING_DESC){ title{romaji} startDate{year} averageScore genres } } }`})});
    const j = await res.json();
    const items = j.data.Page.media;
    anilistCache = items;
    out.innerHTML = `<div class="tgrid">${items.map((m,i)=>`<article class="tcell"><span class="no">${String(i+1).padStart(2,"0")} — Anime · AniList</span><h3>${esc(m.title.romaji)}</h3><span class="sub">${m.startDate.year||""}</span><span class="score">AniList ★ ${m.averageScore ? (m.averageScore/10).toFixed(1)+" / 10" : "—"}</span><span class="genres">${(m.genres||[]).slice(0,3).map(esc).join(" · ")}</span></article>`).join("")}</div><p class="note">Data: AniList (anilist.co) — scores are AniList community scores, not SBL scores.</p>`;
  }catch(e){ out.innerHTML = "<p style='color:var(--mut)'>AniList is unreachable right now — the curated anime list above is still available.</p>"; }
}
function viewWatchlist(){
  const list = T().filter(t=>inWl(t.id));
  return `<section class="block"><p class="kicker">Your list</p><h2 style="font-family:var(--serif);font-weight:500;font-size:40px;margin:10px 0 24px">Watchlist</h2>
  ${list.length ? grid(list,0,list.length) : "<p style='color:var(--mut)'>Your watchlist is empty. Add titles with the ＋ Watchlist button — it is saved in your browser, and in Firebase when you are signed in.</p>"}</section>`;
}
function viewAccount(){
  return `<section class="block"><div class="panel"><h2 style="font-family:var(--serif);font-weight:500;font-size:28px">Your account</h2>
  ${profile ? `<p style="margin-top:12px">Signed in as <b>${esc(profile.name)}</b> (${esc(profile.email)})${profile.role==="admin"?" — Admin":""}</p>
  <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><a class="btn" href="#/watchlist">My watchlist</a><button class="btn ghost" onclick="SBLApp.logout()">Log out</button></div>
  ${profile.role==="admin" ? `<hr class="rule" style="margin:22px 0"><h3>Add a story (admin)</h3><p class="note">Adds an editorial article to this browser session. For a permanent CMS, articles live in Firestore — ask Ayash to wire the admin article form to Firestore.</p>` : ""}`
  : `<p style="margin-top:12px;color:var(--mut)">You are not signed in.</p><div style="display:flex;gap:10px;margin-top:18px"><button class="btn" onclick="SBLApp.openAuth('login')">Log in</button><button class="btn ghost" onclick="SBLApp.openAuth('signup')">Sign up</button></div>`}
  </div></section>`;
}

/* ---------- router ---------- */
let currentList = null;
function route(){
  const h = location.hash || "#/";
  const [path] = h.split("?");
  const parts = path.replace(/^#\//,"").split("/");
  const appEl = $("app"); shown = 8;
  document.querySelectorAll("nav.mainnav a").forEach(a=>a.classList.toggle("on", a.getAttribute("href") === ("#/"+parts[0] || "#/")));
  let html = "";
  if(parts[0]==="" ) html = viewHome();
  else if(parts[0]==="cinema"){ currentList = T().filter(t=>t.type==="movie"); html = listView("Cinema","Movie discovery", currentList, true); }
  else if(parts[0]==="anime"){ html = viewAnime(); currentList = null; }
  else if(parts[0]==="series"){ currentList = T().filter(t=>t.type==="series"); html = listView("Series","Television & web series", currentList, true); }
  else if(parts[0]==="editorial") html = viewEditorial();
  else if(parts[0]==="article") html = viewArticle(parts[1]);
  else if(parts[0]==="title") html = viewTitle(parts[1]);
  else if(parts[0]==="search"){ html = viewSearch(); }
  else if(parts[0]==="watchlist") html = viewWatchlist();
  else if(parts[0]==="account") html = viewAccount();
  else html = viewHome();
  appEl.innerHTML = html;
  window.scrollTo({top:0});
  if(currentList) applyList(currentList);
  if(parts[0]==="search") applySearch();
  if(parts[0]==="anime") loadAnilist();
}
window.addEventListener("hashchange", route);

/* ---------- auth ---------- */
function showAuthTab(tab){
  ["login","signup"].forEach(t=>{ $("form-"+t).classList.toggle("hidden", t!==tab); $("tab-"+t).classList.toggle("on", t===tab); });
}
window.SBLApp.logout = async function(){ await signOut(auth); profile=null; refreshAuthUI(); route(); toast("Logged out"); };
async function loadProfile(user){
  const snap = await getDoc(doc(db,"users",user.uid));
  if(snap.exists()) profile = {uid:user.uid, ...snap.data()};
  else { profile = {uid:user.uid, name:user.email.split("@")[0], email:user.email, role:user.email===ADMIN_EMAIL?"admin":"user"}; await setDoc(doc(db,"users",user.uid), profile); }
  const wl = await getDoc(doc(db,"watchlists",user.uid));
  if(wl.exists() && wl.data().ids) localStorage.setItem("sbl_watchlist", JSON.stringify(wl.data().ids));
}
function refreshAuthUI(){
  $("authBtn").textContent = profile ? ("👤 "+profile.name) : "Sign in";
  $("authBtn").onclick = () => profile ? (location.hash="#/account") : SBLApp.openAuth("login");
}
$("form-signup").addEventListener("submit", async e=>{
  e.preventDefault();
  const name=$("su-name").value.trim(), email=$("su-email").value.trim().toLowerCase(), pass=$("su-pass").value;
  try{ const c = await createUserWithEmailAndPassword(auth,email,pass);
    const role = email===ADMIN_EMAIL?"admin":"user";
    await setDoc(doc(db,"users",c.user.uid), {name,email,role,createdAt:serverTimestamp()});
    profile={uid:c.user.uid,name,email,role}; $("authMsg").textContent="Account created — welcome, "+name+"!"; $("authMsg").className="msg ok"; refreshAuthUI(); setTimeout(()=>SBLApp.closeAuth(),800); route();
  }catch(err){ $("authMsg").textContent = err.code==="auth/email-already-in-use"?"That email already has an account — log in instead.":err.code==="auth/weak-password"?"Password must be at least 6 characters.":err.message; $("authMsg").className="msg err"; }
});
$("form-login").addEventListener("submit", async e=>{
  e.preventDefault();
  const email=$("li-email").value.trim().toLowerCase(), pass=$("li-pass").value;
  try{ const c = await signInWithEmailAndPassword(auth,email,pass); await loadProfile(c.user); $("authMsg").textContent="Welcome back, "+profile.name+"!"; $("authMsg").className="msg ok"; refreshAuthUI(); setTimeout(()=>SBLApp.closeAuth(),800); route();
  }catch(err){ $("authMsg").textContent="Wrong email or password."; $("authMsg").className="msg err"; }
});
$("navSearch").addEventListener("keydown", e=>{ if(e.key==="Enter"){ location.hash = "#/search?q=" + encodeURIComponent(e.target.value); } });
$("newsForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const email = $("newsEmail").value.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ $("newsMsg").textContent="Please enter a valid email address."; $("newsMsg").className="msg err"; return; }
  try{ await addDoc(collection(db,"newsletter"), {email, createdAt:serverTimestamp()}); }catch(err){}
  $("newsMsg").textContent="Thank you — you are subscribed. One email a week, no spam."; $("newsMsg").className="msg ok"; e.target.reset();
});
$("menuBtn").addEventListener("click", ()=>$("mainNav").classList.toggle("open"));
$("year").textContent = new Date().getFullYear();
onAuthStateChanged(auth, async user=>{ if(user){ await loadProfile(user); } else profile=null; refreshAuthUI(); });
refreshAuthUI();
route();
