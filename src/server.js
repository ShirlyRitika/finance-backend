const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json());


app.get("/", (req, res) => {
  res.send("Finance Backend API is running 🚀");
});

const DATA_FILE = path.join(__dirname, "data.json");

let data = { users: [], records: [] };

try {
  if (fs.existsSync(DATA_FILE)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  }
} catch (err) {
  console.log("Error reading data file:", err);
}

let users = data.users.length
  ? data.users
  : [
      { id: 1, name: "Admin User", role: "ADMIN", isActive: true },
      { id: 2, name: "Viewer User", role: "VIEWER", isActive: true }
    ];

let records = data.records || [];


function saveData() {
  try {
    fs.writeFileSync(
      DATA_FILE,
      JSON.stringify({ users, records }, null, 2)
    );
  } catch (err) {
    console.log("Error saving data:", err);
  }
}


const checkRole = (allowedRoles) => {
  return (req, res, next) => {
    const userId = Number(req.headers.userid);

    if (!userId) {
      return res.status(400).json({
        message: "User ID header missing"
      });
    }

    const user = users.find((u) => u.id === userId);

    if (!user || !user.isActive) {
      return res.status(403).json({
        message: "User inactive or not found"
      });
    }

    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({
        message: "Access denied"
      });
    }

    next();
  };
};

app.post("/auth/register", (req, res) => {
  const { name, role } = req.body;

  if (!name || !role) {
    return res.status(400).json({ message: "Name and role required" });
  }

  const newUser = {
    id: Date.now(),
    name,
    role,
    isActive: true
  };

  users.push(newUser);
  saveData();

  res.json({
    message: "User registered",
    user: newUser
  });
});

app.post("/auth/login", (req, res) => {
  const { name } = req.body;

  const user = users.find((u) => u.name === name);

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  if (!user.isActive) {
    return res.status(403).json({ message: "User is inactive" });
  }

  res.json({
    message: "Login successful",
    user
  });
});


app.put("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const { name, role, isActive } = req.body;

  const user = users.find((u) => u.id === id);

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  if (name) user.name = name;
  if (role) user.role = role;
  if (isActive !== undefined) user.isActive = isActive;

  saveData();

  res.json({
    message: "User updated",
    user
  });
});


app.get("/users", checkRole(["ADMIN"]), (req, res) => {
  res.json(users);
});

app.post("/records", checkRole(["ADMIN"]), (req, res) => {
  const { amount, type, category, notes } = req.body;

  if (!amount || amount <= 0) {
    return res.status(400).json({ message: "Invalid amount" });
  }

  if (!["INCOME", "EXPENSE"].includes(type)) {
    return res.status(400).json({ message: "Invalid type" });
  }

  if (!category) {
    return res.status(400).json({ message: "Category required" });
  }

  const newRecord = {
    id: Date.now(),
    amount,
    type,
    category,
    notes: notes || "",
    date: new Date(),
    isDeleted: false
  };

  records.push(newRecord);
  saveData();

  res.json({
    message: "Record added successfully",
    data: newRecord
  });
});

app.get("/records", checkRole(["ADMIN", "ANALYST", "VIEWER"]), (req, res) => {
  const { type, category, search } = req.query;

  let filtered = records.filter((r) => !r.isDeleted);

  if (type) {
    filtered = filtered.filter((r) => r.type === type);
  }

  if (category) {
    filtered = filtered.filter((r) => r.category === category);
  }

  if (search) {
    filtered = filtered.filter((r) =>
      r.category.toLowerCase().includes(search.toLowerCase())
    );
  }

  res.json(filtered);
});

app.put("/records/:id", checkRole(["ADMIN"]), (req, res) => {
  const id = Number(req.params.id);
  const { amount, type, category, notes } = req.body;

  const record = records.find((r) => r.id === id && !r.isDeleted);

  if (!record) {
    return res.status(404).json({ message: "Record not found" });
  }

  if (amount) record.amount = amount;
  if (type) record.type = type;
  if (category) record.category = category;
  if (notes !== undefined) record.notes = notes;

  saveData();

  res.json({
    message: "Record updated",
    data: record
  });
});

app.delete("/records/:id", checkRole(["ADMIN"]), (req, res) => {
  const id = Number(req.params.id);

  const record = records.find((r) => r.id === id);

  if (!record) {
    return res.status(404).json({ message: "Record not found" });
  }

  record.isDeleted = true;
  saveData();

  res.json({
    message: "Record soft deleted"
  });
});

app.get("/dashboard", checkRole(["ADMIN", "ANALYST", "VIEWER"]), (req, res) => {
  let totalIncome = 0;
  let totalExpense = 0;

  let categoryTotals = {};

  records
    .filter((r) => !r.isDeleted)
    .forEach((item) => {
      if (item.type === "INCOME") totalIncome += item.amount;
      if (item.type === "EXPENSE") totalExpense += item.amount;

      if (!categoryTotals[item.category]) {
        categoryTotals[item.category] = 0;
      }
      categoryTotals[item.category] += item.amount;
    });

  res.json({
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
    categoryTotals,
    message: "Dashboard summary generated"
  });
});

const PORT = 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});