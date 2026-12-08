# 📦 StockLedger — Digital Inventory & Sales Management

> A lightweight, zero-dependency web app that helps local grocery and kirana shops manage inventory, track expiry dates, and generate bills — fast.

[![Node.js](https://img.shields.io/badge/Node.js-v16%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-success)]()
[![Frontend](https://img.shields.io/badge/frontend-HTML%20%7C%20CSS%20%7C%20Vanilla%20JS-blue)]()
[![Database](https://img.shields.io/badge/database-JSON%20file-orange)]()
[![Status](https://img.shields.io/badge/status-active-brightgreen)]()

**StockLedger** was built as a **Community Project** for the III Semester B.E. in Computer Science and Engineering at **Government Engineering College, Chamarajanagara**.

---

## 📑 Table of Contents

- [About the Project](#-about-the-project)
- [Features](#-features)
- [Tech Stack](#️-tech-stack)
- [Prerequisites](#-prerequisites)
- [How to Run Locally](#-how-to-run-locally)
- [Demo Accounts](#-demo-accounts)
- [Project Structure](#-project-structure)
- [How to Use](#-how-to-use)
- [Live Demo (Tunnel)](#-live-demo-tunnel)
- [Troubleshooting](#-troubleshooting)
- [Contributing](#-contributing)
- [Acknowledgements](#-acknowledgements)

---

## 📖 About the Project

Small shops usually track stock in paper registers or spreadsheets, which makes it hard to know what's running low, what's about to expire, or how much profit was made today.

**StockLedger** solves this with a single, self-contained web app:

- **No installations, no `npm install`, no build step** — just Node.js and a browser.
- **Data lives in a plain JSON file**, so it's easy to back up, inspect, or move.
- **Keyboard-first billing** means a shopkeeper can bill a customer in seconds.

---

## ✨ Features

| Feature | Description |
| :--- | :--- |
| **📊 Smart Dashboard** | Real-time stats for today's sales, profit, and total stock value. |
| **📦 Inventory Management** | Searchable product list with color-coded status pills (In Stock, Low, Out of Stock, Expiring). |
| **🧾 Fast Billing Counter** | Keyboard-first design — type a product name, press `Enter`, and generate a printable invoice instantly. |
| **🚨 Low-Stock & Expiry Alerts** | Automated warnings for products that need restocking or are nearing their expiry date. |
| **📈 Reports & CSV Export** | Filter sales by date range, view top-selling products, and export data to CSV for Excel. |
| **🔒 Role-Based Access** | Separate views and permissions for the Shop Owner (Admin) and Billing Staff. |
| **🌙 Premium UI** | Modern, responsive Monochrome (Black & White) theme with dark mode aesthetics. |

---

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3 (Custom Variables, Flexbox/Grid), Vanilla JavaScript — *no frameworks*
- **Backend:** Node.js using only the built-in `http` and `fs` modules — **zero NPM dependencies**
- **Database:** JSON file storage (`data/db.json`) with atomic write safety
- **Security:** Token-based session authentication

---

## ✅ Prerequisites

- [Node.js](https://nodejs.org/) **v16 or higher**
- Any modern browser (Chrome, Edge, Firefox, Safari)

Check your Node.js version:

```bash
node -v
```

---

## 🚀 How to Run Locally

You do **not** need to run `npm install`. The project runs entirely on built-in Node.js modules.

**1. Start the server**

```bash
node server.js
```

**2. Open in your browser**

Navigate to:

```text
http://localhost:3000
```

**3. Log in** using one of the [demo accounts](#-demo-accounts) below.

> 💡 **Tip:** To stop the server, press `Ctrl + C` in the terminal.

---

## 🔐 Demo Accounts

Use these credentials to log in:

| Role | Username | Password | Access Level |
| :--- | :--- | :--- | :--- |
| **Owner** | `admin` | `admin123` | Full access (Inventory, Settings, Reports) |
| **Staff** | `staff` | `staff123` | Billing, Dashboard, Read-only Inventory |

> ⚠️ **Security note:** These are demo credentials for local evaluation only. Change them before using the app with real shop data.

---

## 📂 Project Structure

```text
grocery-inventory/
├── server.js           # Node.js backend (API & static file server)
├── index.html          # Main HTML shell
├── README.md           # Project documentation
├── .gitignore          # Git ignore rules
├── css/
│   └── style.css       # Premium Monochrome theme
├── js/
│   ├── api.js          # Fetch wrapper & session management
│   ├── app.js          # Router, navigation, shared helpers
│   ├── dashboard.js    # Home screen analytics
│   ├── inventory.js    # Product table & add/edit logic
│   ├── billing.js      # Cart, checkout, and invoice generation
│   └── reports.js      # Sales analytics & CSV export
└── data/
    └── db.json         # JSON Database (seeded with grocery data)
```

---

## 🧭 How to Use

### 1. Dashboard
Log in and land on the dashboard to see **today's sales**, **profit**, and **current stock value** at a glance.

### 2. Manage Inventory *(Owner)*
- Open **Inventory** to view all products.
- Use the search bar to find an item instantly.
- Check the status pill next to each product: **In Stock**, **Low**, **Out of Stock**, or **Expiring**.
- Add or edit products with the provided form.

### 3. Bill a Customer
- Go to **Billing**.
- Type a product name, press `Enter` to add it to the cart.
- Adjust quantities, then check out to generate a **printable invoice**.

### 4. View Reports *(Owner)*
- Open **Reports**.
- Filter sales by a date range.
- Review top-selling products.
- Export the results to **CSV** for use in Excel.

## 🩺 Troubleshooting

| Problem | Solution |
| :--- | :--- |
| `node: command not found` | Node.js is not installed. Download it from [nodejs.org](https://nodejs.org/). |
| `Error: listen EADDRINUSE :::3000` | Port 3000 is already in use. Stop the other process, or change the port in `server.js`. |
| Page loads but data is empty | Ensure `data/db.json` exists and is valid JSON. |
| Login fails | Verify you are using the exact credentials from the [demo accounts](#-demo-accounts) table. |
| Changes not appearing | Hard-refresh the browser (`Ctrl + Shift + R`) to clear cached JS/CSS. |

---
<p align="center">
  <sub><b>StockLedger</b> — Simple inventory for small shops.</sub>
</p>
