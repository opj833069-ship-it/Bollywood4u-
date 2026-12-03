require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const app = express();
const PORT = process.env.PORT || 3000;
const dataDir = path.join(__dirname, "data");
const uploadDir = path.join(__dirname, "uploads");
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

const db = new Database(path.join(dataDir, "bollywood4u.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS movies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  year INTEGER,
  category TEXT NOT NULL DEFAULT 'Bollywood',
  genre TEXT DEFAULT '',
  language TEXT DEFAULT 'Hindi',
  synopsis TEXT DEFAULT '',
  poster TEXT DEFAULT '',
  trailer_url TEXT DEFAULT '',
  watch_url TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);
const adminUser = process.env.ADMIN_USERNAME || "admin";
const adminPass = process.env.ADMIN_PASSWORD || "ChangeThisPassword123!";
if (!db.prepare("SELECT id FROM admins WHERE username=?").get(adminUser)) {
  db.prepare("INSERT INTO admins(username,password_hash) VALUES(?,?)")
    .run(adminUser, bcrypt.hashSync(adminPass, 12));
}
if (db.prepare("SELECT COUNT(*) AS n FROM movies").get().n === 0) {
  const add = db.prepare("INSERT INTO movies(title,year,category,genre,language,synopsis) VALUES(?,?,?,?,?,?)");
  [
    ["12th Fail",2023,"Bollywood","Drama","Hindi","A story of perseverance and determination."],
    ["Jawan",2023,"Bollywood","Action","Hindi","An action thriller."],
    ["RRR",2022,"South","Action","Telugu","An epic action drama."]
  ].forEach(m => add.run(...m));
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 8*60*60*1000 }
}));
app.use("/uploads", express.static(uploadDir));
app.use(express.static(path.join(__dirname, "public")));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, Date.now() + "-" + Math.random().toString(36).slice(2) + path.extname(file.originalname).toLowerCase())
});
const upload = multer({
  storage, limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ["image/jpeg","image/png","image/webp"].includes(file.mimetype))
});
const safeMovie = row => row;
function requireAdmin(req,res,next) {
  if (!req.session.adminId) return res.status(401).json({ error: "Admin login required" });
  next();
}

app.get("/api/movies", (req,res) => {
  const q = String(req.query.q || "").slice(0,100);
  const category = String(req.query.category || "").slice(0,50);
  let sql = "SELECT * FROM movies WHERE 1=1", args = [];
  if (q) { sql += " AND (title LIKE ? OR genre LIKE ? OR language LIKE ?)"; args.push(`%${q}%`,`%${q}%`,`%${q}%`); }
  if (category && category !== "All") { sql += " AND category=?"; args.push(category); }
  sql += " ORDER BY created_at DESC, id DESC";
  res.json(db.prepare(sql).all(...args).map(safeMovie));
});
app.get("/api/movies/:id", (req,res) => {
  const movie = db.prepare("SELECT * FROM movies WHERE id=?").get(Number(req.params.id));
  if (!movie) return res.status(404).json({error:"Movie not found"});
  res.json(movie);
});
app.post("/api/admin/login", (req,res) => {
  const {username,password} = req.body || {};
  const admin = db.prepare("SELECT * FROM admins WHERE username=?").get(String(username || ""));
  if (!admin || !bcrypt.compareSync(String(password || ""), admin.password_hash))
    return res.status(401).json({error:"Invalid username or password"});
  req.session.regenerate(err => {
    if (err) return res.status(500).json({error:"Could not start session"});
    req.session.adminId = admin.id;
    res.json({ok:true});
  });
});
app.post("/api/admin/logout", requireAdmin, (req,res) => req.session.destroy(() => res.json({ok:true})));
app.get("/api/admin/me", requireAdmin, (_req,res) => res.json({ok:true}));
app.post("/api/admin/movies", requireAdmin, upload.single("posterFile"), (req,res) => {
  const b = req.body;
  if (!b.title || !String(b.title).trim()) return res.status(400).json({error:"Movie title is required"});
  const poster = req.file ? "/uploads/" + req.file.filename : String(b.poster || "");
  const result = db.prepare(`INSERT INTO movies(title,year,category,genre,language,synopsis,poster,trailer_url,watch_url)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(String(b.title).trim(), Number(b.year)||null, String(b.category||"Bollywood"),
    String(b.genre||""), String(b.language||"Hindi"), String(b.synopsis||""), poster, String(b.trailer_url||""), String(b.watch_url||""));
  res.status(201).json(db.prepare("SELECT * FROM movies WHERE id=?").get(result.lastInsertRowid));
});
app.put("/api/admin/movies/:id", requireAdmin, upload.single("posterFile"), (req,res) => {
  const id = Number(req.params.id), old = db.prepare("SELECT * FROM movies WHERE id=?").get(id);
  if (!old) return res.status(404).json({error:"Movie not found"});
  const b = req.body;
  const poster = req.file ? "/uploads/" + req.file.filename : String(b.poster ?? old.poster);
  db.prepare(`UPDATE movies SET title=?,year=?,category=?,genre=?,language=?,synopsis=?,poster=?,trailer_url=?,watch_url=? WHERE id=?`)
    .run(String(b.title||old.title), Number(b.year)||null, String(b.category||old.category), String(b.genre??old.genre),
    String(b.language||old.language), String(b.synopsis??old.synopsis), poster, String(b.trailer_url??old.trailer_url),
    String(b.watch_url??old.watch_url), id);
  res.json(db.prepare("SELECT * FROM movies WHERE id=?").get(id));
});
app.delete("/api/admin/movies/:id", requireAdmin, (req,res) => {
  const result = db.prepare("DELETE FROM movies WHERE id=?").run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({error:"Movie not found"});
  res.json({ok:true});
});

app.get("/admin", (_req,res) => res.sendFile(path.join(__dirname,"public","admin.html")));
app.get("/movie/:id", (_req,res) => res.sendFile(path.join(__dirname,"public","movie.html")));
app.listen(PORT, () => console.log(`Bollywood4u running at http://localhost:${PORT}`));
