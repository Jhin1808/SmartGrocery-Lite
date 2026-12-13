from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import User


def user_by_email(db: Session, email: str, *, lock: bool = False) -> User | None:
    """Prefer exact matches for existing accounts that differ only by case."""
    email = email.strip()
    query = select(User).where(func.lower(User.email) == email.lower())
    if lock:
        query = query.order_by(User.id).with_for_update().execution_options(populate_existing=True)
    matches = db.scalars(query).all()
    if len(matches) == 1:
        return matches[0]
    return next((user for user in matches if user.email == email), None)
