from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import User


def user_by_email(db: Session, email: str) -> User | None:
    """Prefer exact matches for existing accounts that differ only by case."""
    email = email.strip()
    matches = db.scalars(
        select(User).where(func.lower(User.email) == email.lower())
    ).all()
    if len(matches) == 1:
        return matches[0]
    return next((user for user in matches if user.email == email), None)
