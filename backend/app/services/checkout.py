"""Server-side catalogue-price estimate only. Does not reserve stock or make orders."""
from decimal import Decimal, InvalidOperation

from app.schemas.checkout import QuoteLine, QuoteResponse
from app.services.inventory import load_variant_availability, InventoryUnavailableError

CENT = Decimal("0.01")


class QuoteUnavailable(RuntimeError):
    pass


class QuoteRejected(ValueError):
    pass


def money(value):
    try:
        amount = Decimal(str(value))
        if not amount.is_finite() or amount < 0 or amount != amount.quantize(CENT):
            raise ValueError
        return amount.quantize(CENT)
    except (ValueError, InvalidOperation, TypeError):
        raise QuoteUnavailable("Invalid configured money value") from None


def shipping_amount(subtotal, threshold, fee):
    # Owner approved free shipping ABOVE ₹1499; equality is not free.
    return Decimal("0.00") if subtotal > threshold else fee


def _rows(client, table, columns, key, values):
    return (client.table(table).select(columns).in_(key, values).execute().data or [])


def build_quote(client, request):
    quantities = {}
    for line in request.items:
        key = str(line.variant_id)
        quantities[key] = quantities.get(key, 0) + line.quantity
        if quantities[key] > 99:
            raise QuoteRejected("Quantity exceeds the per-item limit.")
    try:
        config = (client.table("shipping_settings")
                  .select("standard_fee,free_shipping_threshold,cod_fee")
                  .eq("enabled", True).limit(2).execute().data or [])
        if len(config) != 1:
            raise QuoteUnavailable("Shipping is not configured for checkout estimates.")
        pin = (client.table("serviceable_pincodes")
               .select("pin,state,serviceable,active,cod_available,shipping_override")
               .eq("pin", request.pin).limit(2).execute().data or [])
        if (len(pin) != 1 or not pin[0]["active"] or not pin[0]["serviceable"]
                or pin[0]["state"] not in ("Telangana", "Andhra Pradesh")):
            raise QuoteRejected("Delivery is not available for this PIN.")
        if request.payment_method == "cod" and not pin[0]["cod_available"]:
            raise QuoteRejected("Cash on delivery is not available for this PIN.")

        variants = _rows(client, "product_variants",
                         "id,product_id,active,price_override", "id", list(quantities))
        by_id = {str(v["id"]): v for v in variants if v["active"]}
        if set(by_id) != set(quantities):
            raise QuoteRejected("An item is unavailable.")
        products = _rows(client, "products",
                         "id,active,publication_status,category_id,subcategory_id,price,currency",
                         "id", list({str(v["product_id"]) for v in variants}))
        product_map = {str(p["id"]): p for p in products}
        category_ids = {str(p[k]) for p in products for k in ("category_id", "subcategory_id") if p.get(k)}
        categories = _rows(client, "categories", "id,active,archived_at", "id", list(category_ids)) if category_ids else []
        visible = {str(c["id"]) for c in categories if c["active"] and c["archived_at"] is None}
        availability = load_variant_availability(client, variants)
        # Until promotions/coupon orchestration is implemented, do not offer an
        # understated or misleading estimate when an active promotion is configured.
        promotions = (client.table("product_promotions").select("id")
                      .in_("product_id", list(product_map)).eq("active", True)
                      .limit(1).execute().data or [])
        if promotions:
            raise QuoteUnavailable("Promotion pricing is not yet available.")
        lines = []
        subtotal = Decimal("0.00")
        for key, quantity in quantities.items():
            variant = by_id[key]
            product = product_map.get(str(variant["product_id"]))
            if (not product or not product["active"] or product["publication_status"] != "published"
                    or product["currency"] != "INR" or str(product["category_id"]) not in visible
                    or (product["subcategory_id"] and str(product["subcategory_id"]) not in visible)
                    or quantity > availability[key]):
                raise QuoteRejected("An item is unavailable in the requested quantity.")
            unit = money(variant["price_override"] if variant["price_override"] is not None else product["price"])
            line_total = unit * quantity
            subtotal += line_total
            lines.append(QuoteLine(variant_id=key, product_id=variant["product_id"], quantity=quantity,
                                  unit_price=unit, line_total=line_total))

        policy = config[0]
        threshold = money(policy["free_shipping_threshold"])
        standard_fee = money(pin[0]["shipping_override"] if pin[0]["shipping_override"] is not None else policy["standard_fee"])
        shipping = shipping_amount(subtotal, threshold, standard_fee)
        cod = money(policy["cod_fee"]) if request.payment_method == "cod" else Decimal("0.00")
        # Catalogue price is GST-inclusive. No tax rates are guessed or added twice.
        return QuoteResponse(items=lines, subtotal=subtotal, shipping=shipping, cod_fee=cod,
                             grand_total=subtotal + shipping + cod, free_shipping_threshold=threshold)
    except (QuoteUnavailable, QuoteRejected):
        raise
    except InventoryUnavailableError:
        raise QuoteUnavailable("Inventory estimate is temporarily unavailable.") from None
    except Exception:
        raise QuoteUnavailable("Checkout estimate is temporarily unavailable.") from None
