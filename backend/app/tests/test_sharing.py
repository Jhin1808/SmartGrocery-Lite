import pytest
from fastapi import HTTPException

from app.models import GroceryList, User
from app.routers import lists
from app.schemas import ShareCreate
from app.tests.conftest import TestingSessionLocal


def test_share_visibility_role_changes_and_revocation(test_user):
    with TestingSessionLocal() as db:
        friend = User(email="Friend@example.com", password_hash="test-hash")
        groceries = GroceryList(name="Groceries", owner_id=test_user.id)
        db.add_all([friend, groceries])
        db.commit()
        list_id = groceries.id
        payload = ShareCreate(email="friend@example.com")
        share = lists.create_or_update_share(list_id, payload, db, test_user)
        assert lists.read_lists(False, db, friend)[0].role == "viewer"
        assert not lists._can_edit(db, groceries, friend)
        with pytest.raises(HTTPException) as denied:
            lists.list_shares(list_id, db, friend)
        assert denied.value.status_code == 404

        lists.hide_list_for_me(list_id, db, friend)
        assert lists.read_lists(False, db, friend) == []
        assert lists.read_lists(True, db, friend)[0].hidden
        lists.unhide_list_for_me(list_id, db, friend)
        payload.role = "editor"
        updated = lists.create_or_update_share(list_id, payload, db, test_user)
        assert updated.id == share.id
        assert len(lists.list_shares(list_id, db, test_user)) == 1
        assert lists._can_edit(db, groceries, friend)

        lists.revoke_share(list_id, share.id, db, test_user)
        assert lists.read_lists(True, db, friend) == []
        with pytest.raises(HTTPException) as revoked:
            lists.get_items(list_id, db, friend)
        assert revoked.value.status_code == 404
