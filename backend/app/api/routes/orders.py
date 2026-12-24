from uuid import UUID
from sqlmodel import func, select
from fastapi import APIRouter, HTTPException
from app.core.config import settings
from app.api.deps import CurrentUser, SessionDep, OrderCreateDependency
from app.models import (
    Order,
    OrderPublic,
    OrdersPublic,
    PostcardImage,
    PaymentMethods,
    OrderAcquiringCreateResponse,
    OrderCreateResponse,
    Currency,
    OrderInstallmentCreateResponse,
    OrderPaymentStatus,
    Message,
)
from app.utils import save_image_to_local, delete_image_from_local
from app.services.order import prepare_order
from app.services.payment import (
    prepare_acquiring_payment,
    create_acquiring_invoice,
)
from app.services.pch import (
    prepare_installment_payment,
    create_installment_payment,
    get_installment_payment_state,  #!!!
    map_pch_payment_status,
)

router = APIRouter(prefix="/orders", tags=["orders"])


@router.get("/", response_model=OrdersPublic)
def read_orders(
    session: SessionDep, current_user: CurrentUser, skip: int = 0, limit: int = 100
) -> OrdersPublic:
    """
    Retrieve orders.
    """
    if not current_user.is_superuser:
        raise HTTPException(status_code=403, detail="Not enough permissions")

    count_statement = select(func.count()).select_from(Order)
    count = session.exec(count_statement).one()
    statement = (
        select(Order).offset(skip).limit(limit).order_by(Order.created_at.desc())
    )
    orders = session.exec(statement).all()

    return OrdersPublic(data=orders, count=count)


@router.get("/{id}", response_model=OrderPublic)
def read_order(session: SessionDep, current_user: CurrentUser, id: UUID) -> OrderPublic:
    """
    Get order by ID.
    """
    order = session.get(Order, id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if not current_user.is_superuser:
        raise HTTPException(status_code=400, detail="Not enough permissions")
    return order


# @router.post("/", response_model=OrderPublic)
# def create_order(
#     *,
#     session: SessionDep,
#     order_in: OrderCreate = Depends(parse_order_create)
# ) -> Any:
#     """
#     Create new order.
#     """
#     order = session.exec(
#       select(Order).filter_by(invoiceId=order_in.invoiceId)
#     ).first()
#     if order:
#       raise HTTPException(status_code=400, detail="Order with this Invoice ID already exists.")

#     order = Order.model_validate(order_in.model_dump(exclude={"postcard_image"}),)

#     if order.personalized_postcard:
#         print("Postcard image: ", order_in.postcard_image)
#         if not order_in.postcard_image:
#             raise HTTPException(status_code=400, detail="Postcard image is required when personalized postcard is enabled")

#         file = order_in.postcard_image

#         if file.content_type not in settings.POSTCARD_IMAGE_UPLOAD_TYPES:
#             raise HTTPException(
#                 status_code=400,
#                 detail="Invalid image format. Only PNG and JPG are allowed."
#             )

#         image = save_image_to_local(
#             order_in.postcard_image,
#             settings.PERSONALIZED_POSTCARD_IMAGES_DIR
#         )
#         postcard_image = PostcardImage(
#             url=image,
#             alt_text="personalized postcard image",
#         )


#         session.add(postcard_image)
#         order.postcard_image = postcard_image

#     session.add(order)
#     session.commit()
#     session.refresh(order)

#     return order


@router.post("/", response_model=OrderCreateResponse)
def create_order(
    *, session: SessionDep, order_in: OrderCreateDependency
) -> OrderCreateResponse:
    """
    Create order and initiate payment.
    """
    if (
        order_in.payment_method == PaymentMethods.INSTALLMENT
        and order_in.currency != Currency.UAH
    ):
        raise HTTPException(
            status_code=422,
            detail="Installment payments are available only in UAH",
        )

    amount, basket = prepare_order(session, order_in)

    # print("\nTOTAL: ", amount, "\n")

    # print("\nORDER IN: ", order_in, "\n")
    order = Order.model_validate(
        order_in.model_dump(exclude={"postcard_image", "basketOrder"}),
        update={"basketOrder": basket, "amount": amount},
    )

    if order.personalized_postcard:
        file = order_in.postcard_image

        if file is None:
            raise HTTPException(
                status_code=400,
                detail="Postcard image is required when personalized postcard is enabled",
            )

        if file.content_type not in settings.POSTCARD_IMAGE_UPLOAD_TYPES:
            raise HTTPException(
                status_code=400,
                detail="Invalid image format. Only PNG and JPG are allowed.",
            )

        image = save_image_to_local(file, settings.PERSONALIZED_POSTCARD_IMAGES_DIR)
        order.postcard_image = PostcardImage(
            url=image, alt_text="personalized postcard image", order_id=order.id
        )

    session.add(order)
    session.commit()
    session.refresh(order)

    # print("\nREDIRECT_URL: ", f"{settings.FRONTEND_HOST}/thank-you", "\n")
    # print(
    #     "\nWEBHOOK_URL: ",
    #     f"{settings.BACKEND_HOST}{settings.API_V1_STR}/payments/callback",
    #     "\n",
    # )

    if order.payment_method == PaymentMethods.FULL:
        payment_in = prepare_acquiring_payment(
            order,
            redirect_url=f"{settings.FRONTEND_HOST}/thank-you",
            webhook_url=(
                f"{settings.BACKEND_HOST.rstrip('/')}"
                f"{settings.API_V1_STR}/payments/callback"
            ),
        )
        # print("\nPAYMENT IN: ", payment_in, "\n")

        payment = create_acquiring_invoice(payment_in)

        # print("\nACQUIRING RESPONSE: ", payment, "\n")

        order.invoiceId = payment.invoiceId
        session.add(order)
        session.commit()

        return OrderAcquiringCreateResponse(pageUrl=payment.pageUrl)

    elif order.payment_method == PaymentMethods.INSTALLMENT:
        payment_in = prepare_installment_payment(
            order,
            webhook_url=(
                f"{settings.BACKEND_HOST.rstrip('/')}"
                f"{settings.API_V1_STR}/pch/callback"
            ),
        )

        # print("\nINSTALLMENT PAYMENT IN: ", payment_in, "\n")
        payment = create_installment_payment(payment_in)

        # print("\nINSTALLMENT PAYMENT: ", payment, "\n")

        # !!!
        # print("\nORDER ID: ", payment.order_id, "\n")
        order.pch_order_id = payment.order_id
        # print("\nPCH ORDER ID: ", order.pch_order_id, "\n")

        session.add(order)
        session.commit()

        # payment_state = get_installment_payment_state(payment.order_id)

        # order.payment_status = map_pch_payment_status(
        #     state=payment_state.state,
        #     sub_state=payment_state.order_sub_state,
        # )
        # order.pch_sub_status = payment_state.order_sub_state

        # session.add(order)
        # session.commit()
        session.refresh(order)
        # print("\nINSTALLMENT ORDER STATE: ", payment_state.model_dump_json(indent=2), "\n")

        return OrderInstallmentCreateResponse(order_id=order.id)

    raise HTTPException(
        status_code=422,
        detail="Unsupported payment method",
    )


@router.delete("/{id}")
def delete_order(
    *, session: SessionDep, current_user: CurrentUser, id: UUID
) -> Message:
    """
    Delete an order.
    """
    order = session.get(Order, id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if not current_user.is_superuser:
        raise HTTPException(status_code=400, detail="Not enough permissions")

    if order.personalized_postcard:
        image = session.exec(
            select(PostcardImage).filter(PostcardImage.order_id == order.id)
        ).first()
        if delete_image_from_local(image.url):
            session.delete(image)

    session.delete(order)
    session.commit()
    return Message(message="Order deleted successfully")


@router.get("/{order_id}/payment-status", response_model=OrderPaymentStatus)
def get_payment_status(*, session: SessionDep, order_id: UUID) -> OrderPaymentStatus:
    order = session.get(Order, order_id)

    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return OrderPaymentStatus(
        payment_status=order.payment_status, pch_sub_status=order.pch_sub_status
    )
