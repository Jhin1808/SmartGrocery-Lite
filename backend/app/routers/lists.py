# app/routers/lists.py
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.database import get_db
from app.users import user_by_email
from app.models import GroceryList, User, ListItem, ListShare, ShareRole, ConnectedStore
from app.schemas import (
    ListCreate, ListRead, ListUpdate,
    ItemCreate, ItemRead, ItemUpdate,
    ShareCreate, ShareRead, ShareRoleUpdate,
    ListReadEx,
)
from app.deps import get_current_user_any as get_current_user
from app.catalog.auto_categorize import categorize as auto_categorize

from app.everyday import record_purchase

router = APIRouter(prefix="/lists", tags=["lists"])

# ---------- helpers ----------

def _get_list_or_404(db: Session, list_id: int) -> GroceryList:
    gl = db.get(GroceryList, list_id)
    if not gl:
        raise HTTPException(status_code=404, detail="List not found")
    return gl

def _can_read(db: Session, gl: GroceryList, user: User) -> bool:
    if gl.owner_id == user.id:
        return True
    share = db.execute(
        select(ListShare).where(
            (ListShare.list_id == gl.id) & (ListShare.user_id == user.id)
        )
    ).scalar_one_or_none()
    return share is not None

def _can_edit(db: Session, gl: GroceryList, user: User) -> bool:
    if gl.owner_id == user.id:
        return True
    share = db.execute(
        select(ListShare).where(
            (ListShare.list_id == gl.id) & (ListShare.user_id == user.id)
        )
    ).scalar_one_or_none()
    return share is not None and share.role == ShareRole.editor

def _require_read(db: Session, gl: GroceryList, user: User):
    if not _can_read(db, gl, user):
        raise HTTPException(status_code=404, detail="List not found")

def _require_edit(db: Session, gl: GroceryList, user: User):
    if not _can_edit(db, gl, user):
        raise HTTPException(status_code=404, detail="List not found")

def _resolve_owned_store_id(db: Session, store_id: Optional[int], user: User) -> Optional[int]:
    if store_id is None:
        return None

    owned_store_id = db.execute(
        select(ConnectedStore.id).where(
            (ConnectedStore.id == store_id) & (ConnectedStore.user_id == user.id)
        )
    ).scalar_one_or_none()
    if owned_store_id is None:
        raise HTTPException(status_code=404, detail="Store not found")
    return owned_store_id

# ---------- Lists ----------

@router.post("/", response_model=ListRead, status_code=201)
def create_list(
    payload: ListCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    new = GroceryList(name=payload.name, owner_id=current_user.id)
    db.add(new)
    db.commit()
    db.refresh(new)
    return new

@router.get("/", response_model=list[ListReadEx])
def read_lists(
    include_hidden: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Owned lists
    owned = db.execute(
        select(GroceryList).where(GroceryList.owner_id == current_user.id)
    ).scalars().all()

    shared = (
        select(GroceryList, ListShare)
        .join(ListShare, ListShare.list_id == GroceryList.id)
        .where(ListShare.user_id == current_user.id)
    )
    if not include_hidden:
        shared = shared.where(ListShare.hidden.is_(False))
    shared_rows = db.execute(shared).all()

    out: list[ListReadEx] = []

    for gl in owned:
        out.append(ListReadEx(
            id=gl.id,
            name=gl.name,
            owner_id=gl.owner_id,
            created_at=getattr(gl, "created_at", None),
            shared=False,
            role="owner",
            hidden=False,
        ))

    for gl, sh in shared_rows:
        out.append(ListReadEx(
            id=gl.id,
            name=gl.name,
            owner_id=gl.owner_id,
            created_at=getattr(gl, "created_at", None),
            shared=True,
            role=("editor" if sh.role == ShareRole.editor else "viewer"),
            hidden=bool(sh.hidden),
        ))

    # De-dup by id (owned wins)
    uniq = {}
    for r in out:
        if r.shared and r.id in uniq:
            # keep existing (owner) over shared
            continue
        uniq[r.id] = r

    # Sort newest first by created_at if available
    ordered = list(uniq.values())
    ordered.sort(key=lambda r: (r.created_at or 0), reverse=True)
    return ordered

@router.post("/{list_id}/hide", status_code=204)
def hide_list_for_me(
    list_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = _get_list_or_404(db, list_id)
    if gl.owner_id == current_user.id:
        raise HTTPException(status_code=400, detail="Owners cannot hide their own list")

    share = db.execute(
        select(ListShare).where(
            (ListShare.list_id == list_id) & (ListShare.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if not share:
        raise HTTPException(status_code=404, detail="List not found")
    share.hidden = True
    db.commit()
    return Response(status_code=204)

@router.delete("/{list_id}/hide", status_code=204)
def unhide_list_for_me(
    list_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    share = db.execute(
        select(ListShare).where(
            (ListShare.list_id == list_id) & (ListShare.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    if not share:
        raise HTTPException(status_code=404, detail="List not found")
    share.hidden = False
    db.commit()
    return Response(status_code=204)

@router.delete("/{list_id}", status_code=204)
def delete_list(
    list_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = db.get(GroceryList, list_id)
    if not gl or gl.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="List not found")
    db.delete(gl)
    db.commit()
    return Response(status_code=204)

# ---------- Items ----------

@router.post("/{list_id}/items", response_model=ItemRead, status_code=status.HTTP_201_CREATED)
def add_item(
    list_id: int,
    payload: ItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = _get_list_or_404(db, list_id)
    _require_edit(db, gl, current_user)

    # Auto-categorize when caller didn't supply one
    category = payload.category
    subcategory = payload.subcategory
    if not category:
        canonical, _display, hint = auto_categorize(payload.name)
        if canonical:
            # Store the canonical path in `category` for filtering; the
            # human-friendly display name is in `subcategory` as a fallback.
            category = canonical
            if not subcategory:
                subcategory = hint

    store_id = _resolve_owned_store_id(db, payload.store_id, current_user)

    item = ListItem(
        name=payload.name,
        quantity=payload.quantity,
        expiry=payload.expiry,
        description=payload.description,
        remind_on=payload.remind_on,
        purchased=(payload.purchased if payload.purchased is not None else False),
        list_id=list_id,
        category=category,
        subcategory=subcategory,
        weight_value=payload.weight_value,
        weight_unit=payload.weight_unit,
        brand=payload.brand,
        barcode=payload.barcode,
        product_image_url=payload.product_image_url,
        price=payload.price,
        price_source=payload.price_source,
        store_id=store_id,
        nutrition_json=payload.nutrition_json,
    )
    db.add(item)
    if item.purchased:
        record_purchase(db, current_user.id, item)
    db.commit()
    db.refresh(item)
    return item

@router.get("/{list_id}/items", response_model=list[ItemRead])
def get_items(
    list_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = _get_list_or_404(db, list_id)
    _require_read(db, gl, current_user)
    return db.execute(
        select(ListItem).where(ListItem.list_id == list_id)
    ).scalars().all()

@router.patch("/items/{item_id}", response_model=ItemRead)
def update_item(
    item_id: int,
    payload: ItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = db.get(ListItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    gl = _get_list_or_404(db, item.list_id)
    _require_edit(db, gl, current_user)

    if payload.name is not None:
        item.name = payload.name or item.name
    if payload.quantity is not None:
        item.quantity = payload.quantity
    if payload.expiry is not None:
        item.expiry = payload.expiry
    if payload.description is not None:
        # allow clearing description with empty string
        item.description = payload.description or None
    try:
        provided = getattr(payload, "model_fields_set", set())
    except Exception:
        provided = set()
    if "remind_on" in provided:
        # allow setting or clearing
        item.remind_on = payload.remind_on
        item.reminded_at = None
    if payload.purchased is not None:
        if payload.purchased and not item.purchased:
            record_purchase(db, current_user.id, item)
        item.purchased = bool(payload.purchased)

    # Catalog fields
    if payload.category is not None:
        item.category = payload.category or None
    if payload.subcategory is not None:
        item.subcategory = payload.subcategory or None
    if payload.weight_value is not None:
        item.weight_value = payload.weight_value
    if payload.weight_unit is not None:
        item.weight_unit = payload.weight_unit or None
    if payload.brand is not None:
        item.brand = payload.brand or None
    if payload.barcode is not None:
        item.barcode = payload.barcode or None
    if payload.product_image_url is not None:
        item.product_image_url = payload.product_image_url or None
    if payload.price is not None:
        item.price = payload.price
        # If caller sets a price but not a source, default to "user"
        if not item.price_source and payload.price_source is None:
            item.price_source = "user"
    if payload.price_source is not None:
        item.price_source = payload.price_source
    if "store_id" in provided:
        item.store_id = _resolve_owned_store_id(db, payload.store_id, current_user)
    if payload.nutrition_json is not None:
        item.nutrition_json = payload.nutrition_json

    db.commit()
    db.refresh(item)
    return item

@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = db.get(ListItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    gl = _get_list_or_404(db, item.list_id)
    _require_edit(db, gl, current_user)
    db.delete(item)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

class InviteClaim(BaseModel):
    token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")


def _invite_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _set_invite(db, list_id, owner_id, digest=None, expires=None):
    result = db.execute(update(GroceryList).where(
        GroceryList.id == list_id, GroceryList.owner_id == owner_id
    ).values(invite_digest=digest, invite_expires=expires))
    if not result.rowcount:
        raise HTTPException(404, "List not found")
    db.commit()


@router.post("/{list_id}/invite")
def create_invite(list_id: int, response: Response, db: Session = Depends(get_db),
                  current_user: User = Depends(get_current_user)):
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(minutes=5)
    _set_invite(db, list_id, current_user.id, _invite_hash(token), expires)
    response.headers["Cache-Control"] = "no-store"
    return {"token": token, "expires_at": expires}


@router.delete("/{list_id}/invite", status_code=204)
def cancel_invite(list_id: int, db: Session = Depends(get_db),
                  current_user: User = Depends(get_current_user)):
    _set_invite(db, list_id, current_user.id)
    return Response(status_code=204)


@router.post("/invites/accept")
def accept_invite(payload: InviteClaim, db: Session = Depends(get_db),
                  current_user: User = Depends(get_current_user)):
    # Consume and grant in one transaction. Only the first claimant gets a row.
    claim = update(GroceryList).where(
        GroceryList.invite_digest == _invite_hash(payload.token),
        GroceryList.invite_expires > datetime.now(timezone.utc),
        GroceryList.owner_id != current_user.id,
    ).values(invite_digest=None, invite_expires=None).returning(GroceryList.id)
    list_id = db.scalar(claim.execution_options(synchronize_session=False))
    if list_id is None:
        raise HTTPException(410, "This code is unavailable. Ask the owner for a new one.")
    share = db.scalar(select(ListShare).filter_by(list_id=list_id, user_id=current_user.id))
    if share:
        db.rollback()
        raise HTTPException(409, "You already have access to this list.")
    db.add(ListShare(list_id=list_id, user_id=current_user.id, role=ShareRole.viewer))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Access changed. Check your lists.")
    return {"list_id": list_id}


# ---------- Sharing (owner-only management) ----------

@router.get("/{list_id}/share", response_model=list[ShareRead])
def list_shares(
    list_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = _get_list_or_404(db, list_id)
    if gl.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="List not found")

    shares = db.execute(
        select(ListShare).where(ListShare.list_id == list_id)
    ).scalars().all()

    return [
        ShareRead(
            id=s.id,
            list_id=s.list_id,
            user_id=s.user_id,
            email=s.user.email if s.user else "",
            role=s.role.value if hasattr(s.role, "value") else str(s.role),
        )
        for s in shares
    ]

@router.post("/{list_id}/share", response_model=ShareRead, status_code=201)
def create_or_update_share(
    list_id: int,
    payload: ShareCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = _get_list_or_404(db, list_id)
    if gl.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="List not found")

    if payload.email.lower() == current_user.email.lower():
        raise HTTPException(status_code=400, detail="Cannot share a list with yourself")

    target = user_by_email(db, payload.email)
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    share = db.execute(
        select(ListShare).where(
            (ListShare.list_id == list_id) & (ListShare.user_id == target.id)
        )
    ).scalar_one_or_none()

    if share:
        share.role = ShareRole(payload.role)
    else:
        share = ListShare(
            list_id=list_id,
            user_id=target.id,
            role=ShareRole(payload.role),
            hidden=False,
        )
        db.add(share)

    db.commit()
    db.refresh(share)

    return ShareRead(
        id=share.id,
        list_id=share.list_id,
        user_id=share.user_id,
        email=target.email,
        role=share.role.value,
    )

@router.patch("/{list_id}/share/{share_id}", response_model=ShareRead)
def update_share_role(
    list_id: int,
    share_id: int,
    payload: ShareRoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = _get_list_or_404(db, list_id)
    if gl.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="List not found")

    share = db.get(ListShare, share_id)
    if not share or share.list_id != list_id:
        raise HTTPException(status_code=404, detail="Share not found")

    share.role = ShareRole(payload.role)
    db.commit()
    db.refresh(share)

    target = db.get(User, share.user_id)
    return ShareRead(
        id=share.id,
        list_id=share.list_id,
        user_id=share.user_id,
        email=target.email if target else "",
        role=share.role.value,
    )

@router.delete("/{list_id}/share/{share_id}", status_code=204)
def revoke_share(
    list_id: int,
    share_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = _get_list_or_404(db, list_id)
    if gl.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="List not found")

    share = db.get(ListShare, share_id)
    if not share or share.list_id != list_id:
        raise HTTPException(status_code=404, detail="Share not found")

    db.delete(share)
    db.commit()
    return Response(status_code=204)

@router.patch("/{list_id}", response_model=ListRead)
def rename_list(
    list_id: int,
    payload: ListUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gl = db.get(GroceryList, list_id)
    if not gl or gl.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="List not found")
    gl.name = payload.name.strip()
    if not gl.name:
        raise HTTPException(status_code=400, detail="Name cannot be empty")
    db.commit()
    db.refresh(gl)
    return gl
