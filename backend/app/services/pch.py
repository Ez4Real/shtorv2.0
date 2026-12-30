import httpx 
from uuid import UUID

from typing import TypeVar
from fastapi import HTTPException
from pydantic import BaseModel, ValidationError
from decimal import Decimal

from app.core.config import settings
from app.core.security import create_monobank_signature
from app.models import (
    Currency,
    Order,
    OrderBasketItem,
    PaymentStatus,
    PaymentSubStatus,
    PCHPaymentStatus,
    PCHBasketItem,
    InstallmentPaymentCreate,
    InstallmentPaymentOrderConfirm,
    InstallmentPaymentCheckPaid,
    InstallmentPaymentGetData,
    InstallmentPaymentRejectOrder,
    PCHPaymentResponse,
    PCHPaymentOrderConfirmResponse,
    PCHPaymentCheckPaidResponse,
    PCHPaymentStateRequest,
    PCHPaymentStateResponse,
    PCHPaymentGetDataResponse,
    PCHPaymentRejectResponse,
    InstallmentPaymentInvoice,
    InvoiceAvailableProgram,
    MONOPCHErrorResponse,
    MONOPCHAPIError
)
from app.services.order import (
    get_unit_price,
    get_shipping_price
)

ResponseT = TypeVar("ResponseT", bound=BaseModel)

def pch_request(
    endpoint: str,
    payload: BaseModel,
    response_model: type[ResponseT],
) -> ResponseT:
    body = payload.model_dump_json(
        exclude_none=True
    ).encode("utf-8")
    
    signature = create_monobank_signature(
        body=body,
        secret=settings.MONOBANK_PCH_SECRET
    )
    
    try:
        with httpx.Client(timeout=15) as client:
            response = client.post(
                f"{settings.MONOBANK_PCH_API.rstrip('/')}/{endpoint.lstrip('/')}",
                content=body,
                headers={
                    "store-id": settings.MONOBANK_PCH_STORE_ID,
                    "signature": signature,
                    "Content-Type": "application/json"
                },
            )
            
            response.raise_for_status()
            
            return response_model.model_validate_json(
                response.content
            )
            
    except httpx.HTTPStatusError as exc:
        try:
            error = MONOPCHErrorResponse.model_validate_json(
                exc.response.content
            )
            message = error.message
        except ValidationError:
            message = "Monobank API request failed."

        raise MONOPCHAPIError(
            status_code=exc.response.status_code,
            message=message,
        ) from exc

    except httpx.RequestError as exc:
        raise MONOPCHAPIError(
            status_code=502,
            message="Unable to connect to Monobank API.",
        ) from exc
        

def create_installment_payment(
    payment_in: InstallmentPaymentCreate
) -> PCHPaymentResponse:
    # payment_in.total_sum=Decimal(1)
    return pch_request(
        "/api/order/create",
        payment_in,
        PCHPaymentResponse
    )

def confirm_installment_order(
    order_in: InstallmentPaymentOrderConfirm
) -> PCHPaymentOrderConfirmResponse:
    return pch_request(
        "/api/order/confirm",
        order_in,
        PCHPaymentOrderConfirmResponse
    )
    
def check_paid_installment_payment(
    order_in: InstallmentPaymentCheckPaid
) -> PCHPaymentCheckPaidResponse:
    return pch_request(
        "/api/order/check/paid",
        order_in,
        PCHPaymentCheckPaidResponse
    )
    
def get_installment_payment_state(
    order_id: UUID
) -> PCHPaymentStateResponse:
    return pch_request(
        "/api/order/state",
        PCHPaymentStateRequest(order_id=order_id),
        PCHPaymentStateResponse
    )
    
    
def get_installment_order_data(
    order_in: InstallmentPaymentGetData
) -> PCHPaymentGetDataResponse:
    return pch_request(
        "/api/order/data",
        order_in,
        PCHPaymentGetDataResponse
    )
    
def reject_installment_order(
    order_in: InstallmentPaymentRejectOrder
) -> PCHPaymentRejectResponse:
    return pch_request(
        "/api/order/reject",
        order_in,
        PCHPaymentRejectResponse
    )


def pick_pch_basket(
    basket: list[OrderBasketItem]
) -> list[PCHBasketItem]:
    return [
        PCHBasketItem(
            name=item.data.title_uk,
            count=item.qty,
            sum=get_unit_price(item, Currency.UAH)
        )
        for item in basket
    ]
    
def prepare_installment_payment(
    order: Order,
    *,
    webhook_url: str,
) -> InstallmentPaymentCreate:
    if order.currency != Currency.UAH:
        raise HTTPException(
            status_code=422,
            detail="Installment payments are available only in UAH"
        )
    
    basket = pick_pch_basket(order.basketOrder)
    
    shipping_price = get_shipping_price(
        order.shipping_method,
        order.currency
    )
    
    if shipping_price > 0:
        basket.append(
            PCHBasketItem(
                name="Доставка",
                count=1,
                sum=shipping_price
            )
        )
    
    if sum(item.sum * item.count for item in basket) != order.amount:
        raise HTTPException(
            status_code=500,
            detail="Payment basket total ptice mismatch"
        )
    # !!!
    print("\nWEBHOOK URL:", webhook_url, "\n")
    return InstallmentPaymentCreate(
        store_order_id=order.id,
        client_phone=order.delivery_address.phone,
        total_sum=order.amount,
        invoice=InstallmentPaymentInvoice(
            number=str(order.id),
            date=order.created_at.date(),
        ),
        available_programs=[
            InvoiceAvailableProgram(),
        ],
        products=basket,
        result_callback=webhook_url,
    )
    
    
def map_pch_payment_status(
    state: PCHPaymentStatus,
    sub_state: PaymentSubStatus,
) -> PaymentStatus:
    match state:
        case PCHPaymentStatus.IN_PROCESS:
            return (
                PaymentStatus.HOLD
                if sub_state == PaymentSubStatus.WAITING_FOR_STORE_CONFIRM
                else PaymentStatus.PROCESSING
            )

        case PCHPaymentStatus.SUCCESS:
            return (
                PaymentStatus.REVERSED
                if sub_state == PaymentSubStatus.RETURNED
                else PaymentStatus.SUCCESS
            )

        case PCHPaymentStatus.FAIL:
            return (
                PaymentStatus.EXPIRED
                if sub_state == PaymentSubStatus.CLIENT_PUSH_TIMEOUT
                else PaymentStatus.FAILURE
            )