from uuid import UUID
from datetime import datetime, timezone
from app.core.config import settings
from typing import Annotated
from pydantic import ValidationError
from fastapi import HTTPException, APIRouter, Request, Header
from app.models import (
    Order,
    PaymentSubStatus,
    PaymentStatus,
    PaymentMethods,
    MONOPCHAPIError,
    PCHPaymentCallback,
    InstallmentPaymentRejectOrder,
    PCHPaymentRejectResponse,
    PCHPaymentOrderConfirmResponse,
    InstallmentPaymentOrderConfirm,
    Message,
)
from app.api.deps import SessionDep
from app.core.security import verify_pch_webhook_signature
from app.services.pch import (
    map_pch_payment_status,
    confirm_installment_order,
    reject_installment_order,
)
from sqlmodel import select

router = APIRouter(prefix="/pch", tags=["pch"])


# Підтвердження видачі товару
@router.post(
    "/orders/{order_id}/confirm-installment",
    response_model=PCHPaymentOrderConfirmResponse,
)
def pch_order_confirm(
    *, session: SessionDep, order_id: UUID
) -> PCHPaymentOrderConfirmResponse:
    """
    Confirm installment payment order by id.
    """
    order = session.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    print("\nORDER FOUND: ", order, "\n")

    if order.payment_method != PaymentMethods.INSTALLMENT:
        raise HTTPException(
            status_code=400, detail="Method is allowed only for installment payments."
        )

    if not order.pch_order_id:
        raise HTTPException(
            status_code=400, detail="Could not find pch order ID for this order."
        )

    if (
        order.payment_status != PaymentStatus.HOLD
        or order.pch_sub_status != PaymentSubStatus.WAITING_FOR_STORE_CONFIRM
    ):
        raise HTTPException(
            status_code=409, detail="Order is not ready for confirmation."
        )

    try:
        response = confirm_installment_order(
            InstallmentPaymentOrderConfirm(order_id=order.pch_order_id)
        )
        print("\nCONFIRM RESPONSE: ", response, "\n")

        if response.order_id != order.pch_order_id:
            raise HTTPException(
                status_code=502, detail="Monobank returned an unexpected order ID."
            )

        order.payment_status = map_pch_payment_status(
            response.state, response.order_sub_state
        )
        order.pch_sub_status = response.order_sub_state

        session.add(order)
        session.commit()
        session.refresh(order)

        return response

    except MONOPCHAPIError as exc:
        session.rollback()

        raise HTTPException(
            status_code=502,
            detail=exc.message,
        ) from exc

    except Exception:
        session.rollback()
        raise


# Callback оновлення статусу замовлення
@router.post("/callback")
async def pch_payment_callback(
    request: Request,
    session: SessionDep,
    signature: Annotated[str, Header()],
):
    """PCH Payment Callback"""
    body = await request.body()

    if not verify_pch_webhook_signature(
        signature=signature, body=body, secret=settings.MONOBANK_PCH_SECRET
    ):
        raise HTTPException(status_code=401, detail="Invalid callback signature")

    try:
        callback = PCHPaymentCallback.model_validate_json(body)
    except ValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail="Invalid callback payload",
        ) from exc

    # !!!
    print(
        "\n MONOBANK CALLBACK UPDATE:",
        callback.order_id,
        callback.state,
        callback.order_sub_state,
    )

    order = session.exec(
        (select(Order).where(Order.pch_order_id == callback.order_id))
    ).one_or_none()

    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    order.payment_status = map_pch_payment_status(
        callback.state,
        callback.order_sub_state,
    )
    order.pch_sub_status = callback.order_sub_state
    order.modified_date = datetime.now(timezone.utc)

    session.commit()
    return Message(message="Order status updated successfully")


# Скасування заявки
@router.post("/order/reject", response_model=PCHPaymentRejectResponse)
async def pch_order_reject(
    *, session: SessionDep, order_id: UUID
) -> PCHPaymentRejectResponse:
    """
    Reject installment payment order by id.
    """
    order = session.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    print("\nORDER FOUND: ", order, "\n")

    if order.payment_method != PaymentMethods.INSTALLMENT:
        raise HTTPException(
            status_code=400,
            detail="Method is allowed only for installment payments.",
        )

    if not order.pch_order_id:
        raise HTTPException(
            status_code=400,
            detail="Could not find pch order ID for this order.",
        )

    try:
        response = reject_installment_order(
            InstallmentPaymentRejectOrder(order_id=order.pch_order_id)
        )
        print("\nREJECT RESPONSE: ", response, "\n")

        if response.order_id != order.pch_order_id:
            raise HTTPException(
                status_code=502, detail="Monobank returned an unexpected order ID."
            )

        order.payment_status = map_pch_payment_status(
            response.state, response.order_sub_state
        )
        order.pch_sub_status = response.order_sub_state

        session.add(order)
        session.commit()
        session.refresh(order)

        return response

    except MONOPCHAPIError as exc:
        session.rollback()

        raise HTTPException(status_code=502, detail=exc.message) from exc

    except Exception:
        session.rollback()
        raise
