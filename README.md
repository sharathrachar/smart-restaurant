# 🍽️ SmartTable AI — Smart Restaurant Table Management System

> AI-powered restaurant operations platform that monitors table occupancy via CCTV/video input using **YOLOv11 + OpenCV**, tracks customer seating & cleaning status, alerts waiters within a 5-minute SLA, predicts table availability, and delivers weekly analytics — all in real time via WebSockets.

![Tech Stack](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Tech Stack](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![Tech Stack](https://img.shields.io/badge/YOLOv11-Ultralytics-FF6F00?logo=pytorch&logoColor=white)
![Tech Stack](https://img.shields.io/badge/OpenCV-4.9+-5C3EE8?logo=opencv&logoColor=white)
![Tech Stack](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?logo=tailwindcss&logoColor=white)
![Tech Stack](https://img.shields.io/badge/WebSockets-Real--Time-010101?logo=socketdotio&logoColor=white)

---

## ✨ Features

### 1. Live Restaurant Dashboard
- Interactive floor plan with 12 pre-configured tables
- Real-time color-coded status: 🟢 Available · 🔴 Occupied · 🟠 Needs Cleaning · 🔵 Reserved
- Live KPI cards: Total, Available, Occupied, Cleaning counts

### 2. AI Camera Monitoring (OpenCV + YOLOv11)
- **Demo Mode** — Synthetic CCTV feed with simulated customer occupancy (no hardware needed)
- **Upload Mode** — Upload any CCTV .mp4/.avi video for real YOLOv11 person detection
- **Webcam Mode** — Live camera integration with real-time AI detection
- Per-table camera ROI zone mapping with person-count association
- Hysteresis-based occupancy transitions (prevents flickering)
- Clear **DEMO vs LIVE AI** badge on every frame

### 3. Waiter Response Tracker (5-Minute SLA)
- Auto-starts timer when customers are seated
- Critical alert triggered if no waiter responds within 5 minutes
- Real-time countdown timers with pulsing critical state
- One-click "Mark Responded" action
- Demo button to fast-forward 6 minutes for demonstration

### 4. Table Cleaning Management
- Automatic `Occupied → Needs Cleaning` transition when guests leave
- Cleaning staff notified via alerts & task board
- Table locked from seating until staff marks it **Cleaned → Available**

### 5. Smart Queue Management
- Add customer groups with party size & zone preference
- AI recommends best available table (capacity fit + zone match + shortest wait)
- Real-time estimated wait times based on historical occupancy duration
- Seat parties directly from queue with one click

### 6. Weekly & Monthly Analytics
- Peak restaurant hours chart (hourly occupancy distribution)
- Daily trend charts: utilization %, average wait time
- Waiter response performance table with SLA compliance %
- Summary KPIs: avg wait, avg occupancy duration, table utilization

### 7. Staff Management
- Role-based access: Admin, Manager, Waiter, Cleaning Staff
- Task board with priorities (Critical / High / Medium / Low)
- Auto-generated tasks for serving & cleaning
- Shift status toggling (On Duty / Off Duty)

### 8. AI Demand Prediction
- Predict busy hours using 28 days of historical session data
- Weighted weekday + hourly demand forecasting
- Recommended waiter staffing per hour
- Staffing gap alerts

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, Tailwind CSS 3.4, Recharts, Lucide Icons |
| **Backend** | Python FastAPI, Uvicorn, SQLAlchemy 2.x |
| **AI / CV** | OpenCV (headless), Ultralytics YOLOv11 |
| **Database** | PostgreSQL (production) / SQLite (auto-fallback) |
| **Real-time** | WebSockets (native FastAPI + browser API) |
| **Auth** | JWT (PBKDF2-SHA256 password hashing) |

---

## 🚀 Quick Start

### Prerequisites
- **Python 3.10+**
- **Node.js 18+**
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/sharathrachar/smart-restaurant.git
cd smart-restaurant
```

### 2. Backend Setup

```bash
cd backend

# Create and activate virtual environment
python -m venv .venv

# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy environment config
cp .env.example .env

# Start the backend server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

> The server auto-creates all database tables + seeds 12 tables, 7 staff, 28 days of history, alerts, queue entries & tasks on first run. If PostgreSQL is unavailable, it **automatically falls back to SQLite** — no extra setup needed.

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start the dev server
npm run dev
```

### 4. Open the App

Navigate to **http://localhost:5173** in your browser.

---

## 🔑 Demo Login Accounts

| Role | Email | Password |
|------|-------|----------|
| **Admin** | `admin@smarttable.ai` | `admin123` |
| **Manager** | `manager@smarttable.ai` | `manager123` |
| **Waiter** | `waiter@smarttable.ai` | `waiter123` |
| **Cleaning** | `cleaning@smarttable.ai` | `clean123` |

The login page includes **one-click demo role buttons** for instant access.

---

## 📡 API Documentation

Once the backend is running, access the auto-generated Swagger docs:

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

### Key API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/login` | Login & get JWT token |
| `GET` | `/api/tables` | List all tables with live status |
| `PATCH` | `/api/tables/{id}/status` | Update table status |
| `POST` | `/api/tables/{id}/waiter-responded` | Log waiter response |
| `POST` | `/api/tables/{id}/mark-cleaned` | Mark table cleaned → available |
| `GET` | `/api/alerts?status=active` | Active alerts with timers |
| `POST` | `/api/alerts/{id}/resolve` | Resolve an alert |
| `GET/POST` | `/api/queue` | Queue management |
| `POST` | `/api/queue/{id}/seat` | Seat party from queue |
| `GET` | `/api/analytics?range_mode=weekly` | Analytics & charts data |
| `GET` | `/api/analytics/predictions` | AI demand forecast |
| `POST` | `/api/camera/start` | Start camera (demo/upload/webcam) |
| `GET` | `/api/camera/status` | Camera detection status + frame |
| `WS` | `/ws/live` | WebSocket for real-time updates |

---

## 📁 Project Structure

```
smart-restaurant/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, lifespan, WebSocket endpoint
│   │   ├── config.py            # Pydantic settings
│   │   ├── database.py          # SQLAlchemy engine (Postgres/SQLite fallback)
│   │   ├── security.py          # JWT auth, password hashing
│   │   ├── schemas.py           # Pydantic request/response models
│   │   ├── seed.py              # Database seeding (tables, staff, 28-day history)
│   │   ├── models/
│   │   │   └── entities.py      # SQLAlchemy ORM models (8 tables)
│   │   ├── routers/
│   │   │   ├── auth.py          # Login & user auth
│   │   │   ├── tables.py        # Table CRUD & status transitions
│   │   │   ├── alerts.py        # Alert management & waiter SLA
│   │   │   ├── queue.py         # Smart queue & seating
│   │   │   ├── staff.py         # Staff & task management
│   │   │   ├── analytics.py     # Analytics & AI predictions
│   │   │   ├── camera.py        # Camera control & video upload
│   │   │   └── settings.py      # System configuration
│   │   ├── services/
│   │   │   ├── table_engine.py  # State machine for table transitions
│   │   │   ├── queue_predictor.py  # Smart queue recommendations
│   │   │   ├── analytics_ai.py # Analytics computation & demand forecasting
│   │   │   └── ws_manager.py   # WebSocket connection manager
│   │   └── cv/
│   │       └── detector.py      # OpenCV + YOLOv11 detection engine
│   ├── requirements.txt
│   ├── schema.sql               # PostgreSQL schema reference
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Router & page switching
│   │   ├── main.jsx             # React entry point
│   │   ├── index.css            # Tailwind directives & animations
│   │   ├── services/
│   │   │   └── api.js           # API client, auth helpers, WebSocket URL
│   │   ├── context/
│   │   │   ├── AuthContext.jsx  # Authentication state
│   │   │   └── LiveDataContext.jsx  # Real-time data (tables, alerts, queue, tasks)
│   │   ├── components/
│   │   │   ├── Layout.jsx       # Sidebar + header shell
│   │   │   ├── FloorPlanCanvas.jsx  # Interactive table grid
│   │   │   └── TableActionPanel.jsx # Table action buttons
│   │   └── pages/
│   │       ├── LoginPage.jsx
│   │       ├── DashboardPage.jsx
│   │       ├── FloorPlanPage.jsx
│   │       ├── CameraMonitoringPage.jsx
│   │       ├── AlertsPage.jsx
│   │       ├── QueuePage.jsx
│   │       ├── StaffPage.jsx
│   │       ├── AnalyticsPage.jsx
│   │       └── SettingsPage.jsx
│   ├── package.json
│   ├── vite.config.js
│   └── tailwind.config.js
└── docker-compose.yml           # Optional PostgreSQL via Docker
```

---

## 🐳 Optional: PostgreSQL via Docker

```bash
docker compose up -d
```

Then update `backend/.env`:
```
DATABASE_URL=postgresql://smarttable:smarttable_secret@localhost:5432/smarttable
```

---

## 📄 License

MIT License — built for demonstration and educational purposes.
