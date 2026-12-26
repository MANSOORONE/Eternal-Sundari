"""Read-only stock availability. Never expose quantity or fall back after cutover."""
class InventoryUnavailableError(RuntimeError):
    pass


def load_variant_availability(client, variants):
    """Return internal availability by stable variant UUID; check product ownership."""
    expected = {str(row["id"]): str(row["product_id"]) for row in variants}
    if not expected:
        return {}
    available = {}
    try:
        ids = list(expected)
        for offset in range(0, len(ids), 200):
            batch = ids[offset:offset + 200]
            result = (client.table("inventory_items")
                      .select("variant_id,product_id,on_hand,reserved")
                      .in_("variant_id", batch).execute())
            for row in result.data or []:
                variant_id = str(row["variant_id"])
                if (variant_id not in batch or variant_id in available
                        or str(row["product_id"]) != expected[variant_id]):
                    raise InventoryUnavailableError("Inventory identity mismatch")
                on_hand, reserved = row["on_hand"], row["reserved"]
                if (type(on_hand) is not int or type(reserved) is not int
                        or not 0 <= reserved <= on_hand):
                    raise InventoryUnavailableError("Invalid stock balance")
                available[variant_id] = on_hand - reserved
        if set(available) != set(expected):
            raise InventoryUnavailableError("Missing authoritative inventory row")
        return available
    except InventoryUnavailableError:
        raise
    except Exception:
        raise InventoryUnavailableError("Inventory read failed") from None
