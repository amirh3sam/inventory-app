const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const bodyParser = require("body-parser");
const cors = require("cors");

const app = express();
const db = new sqlite3.Database("./database.db");

app.use(cors());
app.use(bodyParser.json());
app.use(express.static("public"));


// The second block creates the correct full table:
db.run(`CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT,
  manufacturer TEXT,
  model TEXT,
  quantity INTEGER,
  location TEXT,
  description TEXT
)`);
// Checks an item sent by a client before it reaches the database.
// Returns an error message for the client, or null when the item is fine.
// name and quantity are required (the page's form marks them required too);
// the other fields are optional text.
function validateItem(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Send the item as a JSON object";
  }
  if (typeof body.name !== "string" || body.name.trim() === "") {
    return "name is required";
  }
  // The page sends quantity as text ("12"), scripts usually send a number (12).
  const q = typeof body.quantity === "string" && body.quantity.trim() !== ""
    ? Number(body.quantity)
    : body.quantity;
  if (typeof q !== "number" || !Number.isInteger(q) || q < 0) {
    return "quantity must be a whole number, 0 or more";
  }
  for (const field of ["manufacturer", "model", "location", "description"]) {
    const v = body[field];
    if (v !== undefined && v !== null && typeof v !== "string") {
      return field + " must be text";
    }
  }
  return null;
}

// Get all items
app.get("/api/items", (req, res) => {
  db.all("SELECT * FROM inventory", [], (err, rows) => {
    if (err) {
      console.error("DB error:", err);
      return res.status(500).json({ error: "Database error" });
    }
    res.json(rows);
  });
});

// Add item
app.post("/api/items", (req, res) => {
  const problem = validateItem(req.body);
  if (problem) return res.status(400).json({ error: problem });
  const { name, manufacturer, model, location, description } = req.body;
  const quantity = Number(req.body.quantity);
  db.run(`INSERT INTO inventory (name, manufacturer, model, quantity, location, description)
          VALUES (?, ?, ?, ?, ?, ?)`,
    [name, manufacturer, model, quantity, location, description],
    function (err) {
      if (err) return res.status(500).json(err);
      res.json({ id: this.lastID });
    });
});


// Delete item
app.delete("/api/items/:id", (req, res) => {
    db.run("DELETE FROM inventory WHERE id = ?", req.params.id, function (err) {
        if (err) return res.status(500).json(err);
        // this.changes is the number of rows removed: 0 means there was no such item
        if (this.changes === 0) return res.status(404).json({ error: "No item with that id" });
        res.sendStatus(200);
    });
});

// Update item. PUT replaces the whole item, so send every field you want to keep.
app.put("/api/items/:id", (req, res) => {
  const problem = validateItem(req.body);
  if (problem) return res.status(400).json({ error: problem });
  const { name, manufacturer, model, location, description } = req.body;
  const quantity = Number(req.body.quantity);
  db.run(`UPDATE inventory SET name = ?, manufacturer = ?, model = ?, quantity = ?, location = ?, description = ? WHERE id = ?`,
    [name, manufacturer, model, quantity, location, description, req.params.id],
    function (err) {
      if (err) return res.status(500).json(err);
      if (this.changes === 0) return res.status(404).json({ error: "No item with that id" });
      res.sendStatus(200);
    });
});

// Health check, so the host can tell a live container from a dead one
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// Hosts assign the port through PORT. Fall back to 3000 for local work.
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
