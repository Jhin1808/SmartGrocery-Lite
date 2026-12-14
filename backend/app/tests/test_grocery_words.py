from app.catalog.auto_categorize import categorize


def test_grocery_word_boundaries():
    for name, expected in {
        "Sirloin steak": "meat.beef",
        "TOP SIRLOIN STEAKS, 2 lb": "meat.beef",
        "steak sauce": "condiments.sauce",
        "tuna steak": "seafood.fish",
        "hamburger": "meat.beef",
        "iced tea": "beverages.tea",
        "watermelon": "produce.fruit",
        "sparkling water": "beverages.water",
        "strawberries": "produce.fruit",
        "potatoes": "produce.vegetable",
        "oat milk": "dairy.milk.dairy-free",
    }.items():
        assert categorize(name)[0] == expected, name
    assert categorize("steamer")[0] != "beverages.tea"
