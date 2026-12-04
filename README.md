# Electricity Consumption Visualization and Analysis Dashboard

An interactive full-stack electricity analytics dashboard featuring a **zero-dependency Python REST API + SQLite backend** (`http.server` + `sqlite3`) and a **responsive HTML5/CSS3/JavaScript + Chart.js frontend** with automatic `LocalStorage` fallback.

## Project Structure

```
.
├── backend/
│   ├── __init__.py
│   ├── analytics.py       # Filtering, KPIs, MoM analysis, bill calculator, CSV export
│   ├── db.py              # SQLite schema, 120-day sample seeding, CRUD & settings
│   └── server.py          # ThreadingHTTPServer REST API + static file server
├── tests/
│   ├── __init__.py
│   └── test_backend.py    # Unit & HTTP integration tests
├── data/
│   └── electricity.db     # Auto-created SQLite database on first server run
├── index.html             # Main dashboard UI
├── style.css              # Responsive white/light-blue theme with dark-blue accents
├── script.js              # Interactive charts, filters, CRUD, API/LocalStorage adapter
└── server.py              # CLI entry point to start the Python server
```

## How to Run

### Option 1: Full-Stack Mode (Python Backend + SQLite)
1. Start the Python server (Python 3.10+, zero external packages required):
   ```bash
   python server.py
   ```
2. Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

### Option 2: Standalone Browser Mode (LocalStorage Fallback)
Open `index.html` directly in any modern browser. When the Python backend is not running, the dashboard automatically switches to browser `LocalStorage` with identical charts, filters, bill calculator, CSV export, and CRUD features.

## Running Tests

```bash
python -m unittest discover -s tests -t . -v
```
