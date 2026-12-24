import httpx

from fastapi import HTTPException
from pydantic import ValidationError
from decimal import Decimal

from app.core.config import settings
from app.utils import round_number
from app.services.order import get_shipping_price, get_unit_price
from app.models import (
    Currency,
    Order,
    OrderBasketItem,
    PaymentBasketItem,
    MerchantPaymentInfo,
    PaymentCreate,
    MonobankCreateAcquiringResponse,
)

CURRENCY_CODES: dict[Currency, int] = {
    Currency.UAH: 980,
    Currency.USD: 840,
    Currency.EUR: 978,
}

def to_minor_units(amount: Decimal) -> int:
    return int(
        round_number(amount * 100)
    )

def create_acquiring_invoice(
    payment_in: PaymentCreate
) -> MonobankCreateAcquiringResponse:
    try:
        with httpx.Client(timeout=15) as client:
            response = client.post(
                f"{settings.MONOBANK_ACQUIRING_API}/api/merchant/invoice/create",
                json=payment_in.model_dump(
                    mode="json",
                    exclude_none=True,
                ),
                headers={
                    "X-Token": settings.MONOBANK_ACQUIRE_TOKEN,
                    "Content-Type": "application/json",
                },
            )
        
            response.raise_for_status()
            
            return MonobankCreateAcquiringResponse.model_validate(response.json())
    
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=504,
            detail="Payment provider timeout"
        ) from exc
    
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail="Payment provider rejected the request"
        ) from exc
    
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail="Payment provider unavailable"
        ) from exc
        
    except (ValidationError, ValueError) as exc:
        raise HTTPException(
            status_code=502,
            detail="Invalid payment provider response"
        ) from exc
        
    
    
def pick_payment_basket(
    basket: list[OrderBasketItem],
    currency: Currency,
) -> list[PaymentBasketItem]:
    return [
        PaymentBasketItem(
            name=item.data.title_uk,
            icon=f"{settings.BACKEND_HOST}/media{item.icon}",
            code=item.code,
            unit=item.unit,
            qty=item.qty,
            sum=amount,
            total=amount * item.qty,
        )
        for item in basket
        for amount in [to_minor_units(get_unit_price(item, currency))]
    ]

def prepare_acquiring_payment(
    order: Order,
    *,
    redirect_url: str,
    webhook_url: str,
) -> PaymentCreate:
    basket = pick_payment_basket(
        order.basketOrder,
        order.currency,
    )

    shipping_price = get_shipping_price(
        order.shipping_method,
        order.currency,
    )

    if shipping_price > 0:
        shipping_amount = to_minor_units(shipping_price)

        basket.append(
            PaymentBasketItem(
                name="Доставка",
                icon="",
                code="shipping",
                qty=1,
                sum=shipping_amount,
                total=shipping_amount,
            )
        )

    amount = to_minor_units(order.amount)

    if sum(item.total for item in basket) != amount:
        raise HTTPException(
            status_code=500,
            detail="Payment basket total price mismatch",
        )

    return PaymentCreate(
        amount=amount,
        ccy=CURRENCY_CODES[order.currency],
        merchantPaymInfo=MerchantPaymentInfo(
            reference=str(order.id),
            destination=f"Order #{order.id}",
            customerEmails=[order.email],
            basketOrder=basket,
        ),
        redirectUrl=redirect_url,
        webHookUrl=webhook_url,
    )