# Kyreqo Backend

Built with Django REST Framework.

## Setup Instructions

> [!NOTE]
> The commands below are for Linux and macOS. For Windows, use `python` instead of `python3`, and `venv\Scripts\activate` to activate the virtual environment.

1. Create and activate a virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```
2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Configure database & run migrations:
   By default, Django connects to **PostgreSQL** (`kyreqo` on `localhost:5432`). To use SQLite instead, set `USE_SQLITE=True` in `backend/.env` or prefix your commands with `USE_SQLITE=True`.
   ```bash
   python3 manage.py migrate
   python3 manage.py runserver
   ```

## Running Tests

To run the backend test suite, run the following command from the `backend/` directory:
```bash
python3 manage.py test apps.accounts apps.workspaces apps.collections apps.api_requests apps.environments apps.history
```
Alternatively, you can run them from the repository root using:
```bash
pnpm backend:test
```
