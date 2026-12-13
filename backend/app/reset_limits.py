import hmac
import time

from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.models import ResetRateLimit
from app.security import SECRET_KEY


def allow(identity: str, scope: str, *, db: Session, max_requests: int, window_seconds: int) -> bool:
    """Consume a shared allowance before starting the account transaction."""
    if max_requests < 1:
        return False
    now = int(time.time())
    key = hmac.digest(SECRET_KEY.encode(), f"{scope}:{identity}".encode(), "sha256").hex()
    table = ResetRateLimit.__table__
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    db.execute(delete(table).where(table.c.expires <= now))
    stmt = insert(table).values(key=key, count=1, expires=now + window_seconds)
    result = db.execute(stmt.on_conflict_do_update(
        index_elements=[table.c.key],
        set_={"count": table.c.count + 1},
        where=table.c.count < max_requests,
    ))
    db.commit()
    return result.rowcount == 1
