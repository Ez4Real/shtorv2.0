from decimal import Decimal, ROUND_HALF_UP
from typing import cast
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import QueryableAttribute, selectinload
from sqlmodel import Session, select, col
from app.utils import round_number

from app.models import (
    Currency,
    OrderCreate,
    OrderCreateBasketItem,
    ShippingMethods,
    ProductAttachmentType,
    Product,
    Gift,
    OrderBasketItem,
    ProductCartItem,
    GiftCartItem,
    ProductAttachment,
)

UAH_RATE = Decimal("100") / Decimal("3")

ATTACHMENT_PRICES: dict[
    ProductAttachmentType, dict[Currency, Decimal]
] = {
    ProductAttachmentType.SILVER_CHAIN: {
        Currency.UAH: Decimal("1000"),
        Currency.USD: Decimal("30"),
        Currency.EUR: Decimal("30"),
    },
    ProductAttachmentType.SILVER_ORBIT: {
        Currency.UAH: Decimal("3200"),
        Currency.USD: Decimal("90"),
        Currency.EUR: Decimal("90"),
    }
}

GIFT_LIMITS = {
    Currency.UAH: (Decimal("3333"), Decimal("100000")),
    Currency.USD: (Decimal("100"), Decimal("3000")),
    Currency.EUR: (Decimal("100"), Decimal("3000"))
}

SHIPPING_PRICING: dict[ShippingMethods, dict[Currency, Decimal]] = {
    ShippingMethods.UPS_EXPRESS: {
        Currency.UAH: Decimal("2300"),
        Currency.USD: Decimal("45"),
        Currency.EUR: Decimal("45"),
    },
    ShippingMethods.NOVA_POST: {
        Currency.UAH: Decimal("0"),
        Currency.USD: Decimal("0"),
        Currency.EUR: Decimal("0"),
    },
}

def get_item_price(
    item: Product | Gift | ProductCartItem | GiftCartItem | ProductAttachment,
    currency: Currency,
) -> Decimal:
    return Decimal(str(getattr(item, f"price_{currency.value}")))


def convert_gift_price(
    amount: Decimal,
    from_currency: Currency,
    to_currency: Currency,
) -> Decimal:
    min_amount, max_amount = GIFT_LIMITS[from_currency]
    
    if not min_amount <= amount <= max_amount:
        raise HTTPException(
            status_code=422,
            detail=f"Gift amount must be between {min_amount} and {max_amount} {from_currency.value}"
    )
    
    if from_currency != to_currency:
        if from_currency == Currency.UAH:
            amount /= UAH_RATE
        elif to_currency == Currency.UAH:
            amount *= UAH_RATE

    return round_number(amount)


def get_gift_price(
    item: OrderCreateBasketItem,
    gift: Gift,
    currency: Currency,
) -> Decimal:
    if item.certificate_type is None:
        raise HTTPException(422, "Certificate type is required")

    if not gift.dynamic_price:
        if (
            item.custom_price is not None
            or item.custom_price_currency is not None
        ):
            raise HTTPException(422, "Gift has a fixed price")

        return get_item_price(gift, currency)

    if (
        item.custom_price is None
        or item.custom_price_currency is None
    ):
        raise HTTPException(422, "Invalid custom gift price")

    return convert_gift_price(
        amount=item.custom_price,
        from_currency=item.custom_price_currency,
        to_currency=currency,
    )

def get_unit_price(
    item: OrderBasketItem,
    currency: Currency,
) -> Decimal:
    price_key = f"price_{currency.value}"
    data = item.data

    price = getattr(data, price_key)

    if data.type == "product" and data.attachment is not None:
        price += getattr(data.attachment, price_key)

    return price

def calculate_basket_amount(
    basket: list[OrderBasketItem],
    currency: Currency,
) -> Decimal:
    return round_number(
        sum(
            (
                get_unit_price(item, currency) * item.qty
                for item in basket
            ),
            Decimal("0"),
        )
    )


def get_shipping_price(
    method: ShippingMethods,
    currency: Currency
) -> Decimal:  
    return SHIPPING_PRICING[method][currency]


def convert_order_basket(
    order_in: OrderCreate,
    products: dict[UUID, Product],
    gifts: dict[UUID, Gift],
) -> list[OrderBasketItem]:
    basket: list[OrderBasketItem] = []

    for item in order_in.basketOrder:
        data: ProductCartItem | GiftCartItem

        if item.type == "product":
            product = products.get(item.id)

            if product is None:
                raise HTTPException(404, "Product not found")

            attachment = None

            if item.attachment is not None:
                if not product.attachment:
                    raise HTTPException(422, "Attachment not available")

                prices = ATTACHMENT_PRICES[item.attachment]

                attachment = ProductAttachment(
                    name=item.attachment,
                    price_uah=prices[Currency.UAH],
                    price_usd=prices[Currency.USD],
                    price_eur=prices[Currency.EUR],
                )

            data = ProductCartItem.model_validate(
                product,
                update={
                    "size": item.size,
                    "attachment": attachment,
                },
            )

            images = product.images

        elif item.type == "gift":
            gift = gifts.get(item.id)

            if gift is None:
                raise HTTPException(404, "Gift not found")

            data = GiftCartItem.model_validate(
                gift,
                update={
                    "certificate_type": item.certificate_type,
                    "custom_price": item.custom_price,
                    "custom_price_currency": item.custom_price_currency,
                    "price_uah": get_gift_price(item, gift, Currency.UAH),
                    "price_usd": get_gift_price(item, gift, Currency.USD),
                    "price_eur": get_gift_price(item, gift, Currency.EUR),
                },
            )

            images = gift.images
        else:
            raise HTTPException(422, "Invalid basket item type")

        basket.append(
            OrderBasketItem(
                id=item.id,
                qty=item.qty,
                code=str(item.id),
                icon=images[0].url if images else "",
                data=data,
            )
        )

    return basket


def prepare_order(
    session: Session,
    order_in: OrderCreate,
) -> tuple[Decimal, list[OrderBasketItem]]:
    product_ids = {
        item.id for item in order_in.basketOrder
        if item.type == "product"
    }

    gift_ids = {
        item.id for item in order_in.basketOrder
        if item.type == "gift"
    }
    
    products = {
        product.id: product
        for product in session.exec(
            select(Product)
            .where(col(Product.id).in_(product_ids))
            .options(selectinload(cast(QueryableAttribute, Product.images)))
        ).all()
    } if product_ids else {}

    gifts = {
        gift.id: gift
        for gift in session.exec(
            select(Gift)
            .where(col(Gift.id).in_(gift_ids))
            .options(selectinload(cast(QueryableAttribute, Gift.images)))
        ).all()
    } if gift_ids else {}

    basket = convert_order_basket(order_in, products, gifts)
    
    subtotal = calculate_basket_amount(
        basket,
        order_in.currency,
    )
    
    shipping_price = get_shipping_price(
        order_in.shipping_method,
        order_in.currency,
    )

    total = subtotal + shipping_price
    return total, basket