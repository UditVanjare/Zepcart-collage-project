# Zepcart — Express Grocery Delivery App

An express grocery delivery web application built with **HTML, CSS, Vanilla JavaScript**, **Express.js**, and **MongoDB (Mongoose)**.

## Project Structure

- **Backend**: `backend/server.js`, `backend/config/`, `backend/models/`, `backend/seed.js`, `backend/package.json`
- **Storefront**: `frontend/index.html`, `frontend/css/`, `frontend/js/`, `frontend/images/`
- **Admin Dashboard**: `frontend/admin.html`, `frontend/css/admin.css`, `frontend/js/admin.js`

## How to Run

1. Make sure **MongoDB** is running locally (or set `MONGO_URI` in `backend/.env`).
2. Start the backend:
   ```bash
   cd backend
   npm install
   npm start
   ```
3. Open `http://localhost:3000` (and `http://localhost:3000/admin.html` for the Admin Panel).
