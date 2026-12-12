# SmartGrocery-Lite

[ToBuyLists](https://www.tobuylists.com) is a shared grocery list for households. Create a list, invite a shopper as an editor or viewer, and check off items as you shop. Open **Everyday** to restock items from your purchase history. The account menu also includes Stores, Recipes and Templates when enabled.

## How a purchase is saved

1. The list page sends a PATCH request to `/lists/items/{item_id}` with the new purchase status.
2. FastAPI checks list permissions, writes the change through SQLAlchemy and returns the saved item.
3. The shopping page updates the checkbox and offers Undo after the request succeeds. Undo saves another change.
4. The visible shopping page checks for item changes every 30 seconds and on focus or reconnect. Changes can take time to appear on another device. Offline edits are not queued.

## Check a shared list

Use a disposable list with two accounts. Invite the second account as an editor, then open the list in both browsers.

- Check off milk. Refocus the second browser and verify the checkbox. Use Undo and check again.
- Disconnect one browser before checking an item. Verify it reports a failure. Reconnect and compare with the saved list.
- Change the editor to a viewer. Reload and confirm the viewer can read the list but cannot edit it.

## Local development

Review `.env.example` and use a separate development database. With the local environment configured, run `docker compose up --build` from the repository root.

For backend item tests, install `backend/requirements.txt` in a virtual environment and run `python -m pytest app/tests/test_item_fields.py` from `backend`. The test fixtures recreate tables in a local SQLite test database.

See the [domain migration guide](docs/tobuylists-migration.md) for frontend API, Google OAuth, cookie and CORS settings.

## Tech Stack

### Frontend
- React
- React Router
- Bootstrap / React-Bootstrap

### Backend
- FastAPI
- SQLAlchemy
- Alembic
- Authlib
- JWT-based authentication

### Infrastructure
- Docker Compose
- PostgreSQL
- Environment-based configuration

## Project Structure

```text
SmartGrocery-Lite/
├── backend/
├── frontend/
├── docker-compose.yml
├── .env.example
├── README.md
└── .gitignore
