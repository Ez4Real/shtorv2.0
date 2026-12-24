import json
import uuid
import re
from datetime import datetime, timezone, date as Date
from decimal import Decimal
from app.utils import normalize_ua_phone

from typing import Literal, Annotated
from typing_extensions import Self
from pydantic import EmailStr, BaseModel, StringConstraints, ConfigDict, \
    model_validator, field_validator, field_serializer,  TypeAdapter, AfterValidator
from sqlmodel import Field, Relationship, SQLModel, JSON
from sqlalchemy import UniqueConstraint, TypeDecorator, Column, Text
from fastapi import UploadFile, File, Form
from enum import Enum

# Shared properties
class UserBase(SQLModel):
    email: EmailStr = Field(unique=True, index=True, max_length=255)
    is_active: bool = True
    is_superuser: bool = False
    full_name: str | None = Field(default=None, max_length=255)

# Properties to receive via API on creation
class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=40)

class UserRegister(SQLModel):
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=40)
    full_name: str | None = Field(default=None, max_length=255)

# Properties to receive via API on update, all are optional
class UserUpdate(UserBase):
    email: EmailStr | None = Field(default=None, max_length=255)  # type: ignore
    password: str | None = Field(default=None, min_length=8, max_length=40)

class UserUpdateMe(SQLModel):
    full_name: str | None = Field(default=None, max_length=255)
    email: EmailStr | None = Field(default=None, max_length=255)

class UpdatePassword(SQLModel):
    current_password: str = Field(min_length=8, max_length=40)
    new_password: str = Field(min_length=8, max_length=40)

# Database model, database table inferred from class name
class User(UserBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    hashed_password: str
    products: list["Product"] = Relationship(back_populates="owner", cascade_delete=True)

# Properties to return via API, id is always required
class UserPublic(UserBase):
    id: uuid.UUID

class UsersPublic(SQLModel):
    data: list[UserPublic]
    count: int
    
    
class ImageBase(SQLModel):
    url: str
    alt_text: str | None = None

class ImagesUpload(BaseModel):
    images: list[UploadFile] = File(...)

class ImageCreate(ImageBase):
    pass
    
class ImageUpdate(ImageBase):
    id: uuid.UUID


class DeviceType(str, Enum):
    desktop = "desktop"
    mobile = "mobile"

class CollectionBase(SQLModel):
    title: str = Field(unique=True, index=True, min_length=1, max_length=255)
    
    @model_validator(mode='before')
    def validate_to_json(cls, value):
        if isinstance(value, str):
            return cls(**json.loads(value))
        return value
    
class CollectionCreate(CollectionBase):
    banner_desktop: UploadFile
    banner_mobile: UploadFile

class CollectionUpdate(SQLModel):
    title: str | None = Field(default=None, min_length=1, max_length=255) 
    order: int | None = Field(default=None)
    banner_desktop: UploadFile | None = File(default=None)
    banner_mobile: UploadFile | None = File(default=None)


class Collection(CollectionBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    order: int = Field(index=True, unique=True, gt=0) 
    banners: list["CollectionBanner"] = Relationship(back_populates="collection", sa_relationship_kwargs={"cascade": "all, delete-orphan"})
    products: list["Product"] = Relationship(back_populates="collection", cascade_delete=False)

    @property
    def banner_desktop(self) -> "CollectionBanner":
        return next((b for b in self.banners if b.device_type == DeviceType.desktop), None)
    @property
    def banner_mobile(self) -> "CollectionBanner":
        return next((b for b in self.banners if b.device_type == DeviceType.mobile), None)
    

class CollectionBanner(ImageBase, table=True):
    __tablename__ = "collection_banner"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    collection_id: uuid.UUID = Field(
        foreign_key="collection.id", nullable=False, ondelete="CASCADE"
    )
    device_type: DeviceType = Field(index=True)
    collection: Collection = Relationship(back_populates="banners")

class CollectionBannerPublic(ImageBase):
    id: uuid.UUID
    device_type: DeviceType

class CollectionPublic(CollectionBase):
    id: uuid.UUID
    created_at: datetime
    order: int
    banner_desktop: CollectionBannerPublic
    banner_mobile: CollectionBannerPublic

class CollectionsPublic(SQLModel):
    data: list[CollectionPublic]
    count: int
    min_order: int
    max_order: int


# Shared properties
class ProductCategoryBase(SQLModel):
    title_en: str = Field(min_length=1, max_length=255, unique=True)
    title_uk: str = Field(min_length=1, max_length=255, unique=True) 

class ProductCategoryCreate(ProductCategoryBase): pass

class ProductCategoryUpdate(ProductCategoryBase):
    title_en: str | None = Field(default=None, min_length=1, max_length=255, unique=True)
    title_uk: str | None = Field(default=None, min_length=1, max_length=255, unique=True)

class ProductCategory(ProductCategoryBase, table=True):
    __tablename__ = "product_category"
    
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    products: list["Product"] = Relationship(back_populates="category", cascade_delete=False)

class ProductCategoryPublic(ProductCategoryBase):
    id: uuid.UUID
    created_at: datetime
    
class ProductCategoriesPublic(SQLModel):
    data: list[ProductCategoryPublic]
    count: int
    

class ProductBase(SQLModel):
    sizes: list[str] | None = Field(default=None, sa_type=JSON, min_length=2)
    title_en: str = Field(min_length=1, max_length=255)
    title_uk: str = Field(min_length=1, max_length=255)
    description_en: str = Field(sa_column=Column(Text, nullable=False))
    description_uk: str = Field(sa_column=Column(Text, nullable=False))
    category_id: uuid.UUID
    collection_id: uuid.UUID
    price_usd: float = Field(ge=0.9, le=99999.0)
    price_uah: float = Field(ge=0.9, le=99999.0)
    price_eur: float = Field(ge=0.9, le=99999.0)
    attachment: bool = Field(default=False)
    is_gift: bool = Field(default=False)
    in_stock: bool = Field(default=True)
    preorder: bool = Field(default=False)
    
    # code: str = Field(min_length=1, max_length=255, unique=True)
    
    @model_validator(mode='before')
    def validate_to_json(cls, value):
        if isinstance(value, str):
            return cls(**json.loads(value))
        return value
    
    
class ProductImage(ImageBase, table=True):
    __tablename__ = "product_images"
    __table_args__ = (UniqueConstraint("product_id", "order", name="unique_product_image_order"),)
    
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    product_id: uuid.UUID = Field(
        foreign_key="product.id", nullable=False, ondelete="CASCADE"
    )
    product: "Product" = Relationship(back_populates="images")
    order: int = Field(default=None)
     
class ProductCreate(ProductBase):
    images: list[UploadFile]


class ProductUpdateBase(SQLModel):
    sizes: list[str] | None = Field(default=None, sa_type=JSON, min_length=2)
    title_en: str | None = Field(default=None, min_length=1, max_length=255)
    title_uk: str | None = Field(default=None, min_length=1, max_length=255)
    description_en: str | None = Field(
        sa_column=Column(Text),
        default=None
    )
    description_uk: str | None = Field(
        sa_column=Column(Text),
        default=None
    )
    category_id: uuid.UUID | None = Field(default=None)
    collection_id: uuid.UUID | None = Field(default=None)
    price_usd: float | None = Field(default=None, ge=0.9, le=99999.0)
    price_uah: float | None = Field(default=None, ge=0.9, le=99999.0)
    price_eur: float | None = Field(default=None, ge=0.9, le=99999.0)
    attachment: bool | None = Field(default=None)
    is_gift: bool | None = Field(default=None)
    in_stock: bool | None = Field(default=None)
    preorder: bool | None = Field(default=None)
    
    @model_validator(mode='before')
    def validate_to_json(cls, value):
        if isinstance(value, str):
            return cls(**json.loads(value))
        return value

class ProductUpdate(ProductUpdateBase):
    images: list[UploadFile] | None = Field(default=None)
    
    
class Product(ProductBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    owner_id: uuid.UUID = Field(
        foreign_key="user.id", nullable=False, ondelete="CASCADE"
    )
    owner: User | None = Relationship(back_populates="products")
    
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    order: int = Field(index=True, unique=True, gt=0) 
    
    category_id: uuid.UUID = Field(
        foreign_key="product_category.id",
        index=True,
        ondelete="RESTRICT"
    )
    category: ProductCategory = Relationship(
        back_populates="products"
    )
    
    collection_id: uuid.UUID = Field(
        foreign_key="collection.id",
        index=True,
        ondelete="RESTRICT"
    )
    collection: Collection = Relationship(
        back_populates="products"
    )
    
    images: list[ProductImage] = Relationship(back_populates="product", cascade_delete=True)

# Properties to return via API, id is always required
class ProductPublic(ProductBase):
    id: uuid.UUID
    owner_id: uuid.UUID
    created_at: datetime
    order: int
    collection: CollectionPublic
    category: ProductCategoryPublic
    images: list[ProductImage]
    preorder: bool

class ProductsPublic(SQLModel):
    data: list[ProductPublic]
    count: int
    min_order: int | None
    max_order: int | None
    
    
class GiftOccasion(str, Enum):
    STANDARD = "STANDARD"
    MARCH8 = "MARCH8"
    
class GiftBase(SQLModel):
    title_en: str = Field(min_length=1, max_length=255)
    title_uk: str = Field(min_length=1, max_length=255)
    description_en: str = Field(sa_column=Column(Text, nullable=False))
    description_uk: str = Field(sa_column=Column(Text, nullable=False))
    price_usd: float = Field(ge=0.9, le=99999.0)
    price_uah: float = Field(ge=0.9, le=99999.0)
    price_eur: float = Field(ge=0.9, le=99999.0)
    
    dynamic_price: bool = Field(default=False)
    occasion: GiftOccasion = Field(default=GiftOccasion.STANDARD, index=True)
    
    @model_validator(mode='before')
    def validate_to_json(cls, value):
        if isinstance(value, str):
            return cls(**json.loads(value))
        return value
    

class GiftImage(ImageBase, table=True):
    __tablename__ = "gift_images"
    __table_args__ = (UniqueConstraint("gift_id", "order", name="unique_gift_image_order"),)
    
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    gift_id: uuid.UUID = Field(
        foreign_key="gift.id", nullable=False, ondelete="CASCADE"
    )
    gift: "Gift" = Relationship(back_populates="images")
    order: int = Field(default=None)

class GiftCreate(GiftBase):
    images: list[UploadFile]
    
    
class GiftUpdateBase(SQLModel):
    title_en: str | None = Field(default=None, min_length=1, max_length=255)
    title_uk: str | None = Field(default=None, min_length=1, max_length=255)
    description_en: str | None = Field(
        sa_column=Column(Text),
        default=None
    )
    description_uk: str | None = Field(
        sa_column=Column(Text),
        default=None
    )
    price_usd: float | None = Field(default=None, ge=0.9, le=99999.0)
    price_uah: float | None = Field(default=None, ge=0.9, le=99999.0)
    price_eur: float | None = Field(default=None, ge=0.9, le=99999.0)
    dynamic_price: bool | None = Field(default=None) 
    occasion: GiftOccasion | None = Field(default=None)
    
    @model_validator(mode='before')
    def validate_to_json(cls, value):
        if isinstance(value, str):
            return cls(**json.loads(value))
        return value

class GiftUpdate(GiftUpdateBase): 
    images: list[UploadFile] | None = Field(default=None)
    
class Gift(GiftBase, table=True):
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    order: int = Field(index=True, unique=True, gt=0)
    images: list[GiftImage] = Relationship(back_populates="gift", cascade_delete=True)

class GiftPublic(GiftBase):
    id: uuid.UUID
    created_at: datetime
    order: int
    images: list[GiftImage]
    occasion: GiftOccasion

class GiftsPublic(SQLModel):
    data: list[GiftPublic]
    count: int
    min_order: int
    max_order: int
    

class PydanticJSONType(TypeDecorator):
    impl = JSON

    def __init__(self, pydantic_model: type[BaseModel], *args, **kwargs):
        self.pydantic_model = pydantic_model
        super().__init__(*args, **kwargs)

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        return json.loads(value.json())

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return self.pydantic_model.model_validate(value)
    

class Address(SQLModel):
    country: str
    first_name: str
    last_name: str
    address: str
    additional: str | None = Field(default=None)
    postal_code: str
    city: str
    phone: Annotated[str, StringConstraints(strip_whitespace=True, min_length=7, max_length=20)]
    
    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        if not re.fullmatch(r"^\+?[0-9\s\-()]{7,20}$", v):
            raise ValueError("Invalid phone number format")
        return v
    
class ShippingMethods(str, Enum):
    UPS_EXPRESS = "ups_express"
    NOVA_POST = "nova_post"
    


class CartProductBase(SQLModel):
    id: uuid.UUID
    
    title_en: str
    title_uk: str
    
    price_usd: Decimal = Field(gt=0)
    price_uah: Decimal = Field(gt=0)
    price_eur: Decimal = Field(gt=0)
    
    
class ProductAttachmentType(str, Enum):
    SILVER_ORBIT = "silver-orbit"
    SILVER_CHAIN = "silver-chain"
    
class ProductAttachment(SQLModel):
    name: ProductAttachmentType
    price_usd: Decimal = Field(gt=0)
    price_uah: Decimal = Field(gt=0)
    price_eur: Decimal = Field(gt=0)
    
# class ProductCartItem(CartProductBase):
#     type: Literal["product"] = "product"
#     description_en: str = Field(sa_column=Column(Text, nullable=False))
#     description_uk: str = Field(sa_column=Column(Text, nullable=False))
#     collection: CollectionPublic
#     category: ProductCategoryPublic
#     images: list[ProductImage]
#     size: str | None
#     preorder: bool
#     attachment: ProductAttachment | None

class ProductCartItem(CartProductBase):
    type: Literal["product"] = "product"

    size: str | None = None
    preorder: bool = False
    attachment: ProductAttachment | None = None

class CertificateType(str, Enum):
    PHYSICAL = "physical"
    DIGITAL = "digital"
    
    
class Currency(str, Enum):
    UAH = "uah"
    USD = "usd"
    EUR = "eur"    

# class GiftCartItem(CartProductBase):
#     type: Literal["gift"] = "gift"
#     description_en: str = Field(sa_column=Column(Text, nullable=False))
#     description_uk: str = Field(sa_column=Column(Text, nullable=False))
#     images: list[GiftImage]
#     certificate_type: CertificateType

class GiftCartItem(CartProductBase):
    type: Literal["gift"] = "gift"

    certificate_type: CertificateType

    custom_price: Decimal | None = None
    custom_price_currency: Currency | None = None

# class PydanticJSONListType(TypeDecorator):
#     impl = JSON

#     def process_bind_param(self, value, dialect):
#         if value is None:
#             return None
#         return [json.loads(item.model_dump_json()) for item in value]

#     def process_result_value(self, value, dialect):
#         if value is None:
#             return None

#         def detect_type(item: dict):
#             data_type = item["data"].get("type")
#             if data_type == "product":
#                 item["data"] = ProductCartItem.model_validate(item["data"])
#             elif data_type == "gift":
#                 item["data"] = GiftCartItem.model_validate(item["data"])
#             else:
#                 raise ValueError(f"Unknown data type: {data_type}")
#             return OrderBasketItem(**item)

#         return [detect_type(item) for item in value]

class PydanticJSONListType(TypeDecorator):
    impl = JSON
    cache_ok = True

    def __init__(self, item_type):
        super().__init__()
        self.item_type = item_type
        self.adapter = TypeAdapter(list[item_type])

    def process_bind_param(self, value, dialect):
        if value is None:
            return None

        return self.adapter.dump_python(value, mode="json")

    def process_result_value(self, value, dialect):
        if value is None:
            return None

        return self.adapter.validate_python(value)


class BasketItemBase(SQLModel):
    icon: str # Лінк на зображення товару
    unit: str = Field(default="шт.") # Назва одиниці вимiру товару
    code: str # Код товару, обов’язковий для фіскалізації
    qty: int = Field(gt=0) # Кількість одиниць товару
    
class PaymentBasketItem(BasketItemBase):
    name: str # Назва товару
    sum: int = Field(gt=0) # Сума у мінімальних одиницях валюти за одиницю товару;
    total: int = Field(gt=0) # Сума у мінімальних одиницях валюти за всю кількість товарів

    
# BasketItemData = Annotated[Union[ProductCartItem, GiftCartItem], Field(discriminator="type")]
BasketItemData = Annotated[
    ProductCartItem | GiftCartItem,
    Field(discriminator="type"),
]

# class OrderCreateBasketItem(PaymentBasketItem):
#     id: uuid.UUID
#     data: BasketItemData
class OrderCreateBasketItem(SQLModel):
    type: Literal["product", "gift"]
    id: uuid.UUID
    qty: int = Field(gt=0)

    size: str | None = None
    attachment: ProductAttachmentType | None = None
    certificate_type: CertificateType | None = None
    
    custom_price: Decimal | None = None
    custom_price_currency: Currency | None = None
    
class OrderBasketItem(BasketItemBase):
    id: uuid.UUID
    data: BasketItemData

class PostcardLanguages(str, Enum):
    ENGLISH = "en"
    UKRAINIAN = "uk"
    
class PersonalizedPostcardBase(SQLModel):
    content: str = Field(min_length=1, max_length=600)
    language: PostcardLanguages
    
class PersonalizedPostcardCreate(PersonalizedPostcardBase):
    pass
    
class PersonalizedPostcard(PersonalizedPostcardBase):
    image: ImageBase
    
class PostcardImage(ImageBase, table=True):
    __tablename__ = "postcard_image"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    order_id: uuid.UUID = Field(
        foreign_key="order.id", nullable=False, ondelete="CASCADE"
    )
    order: "Order" = Relationship(back_populates="postcard_image")
    # //////
    
    
class PaymentMethods(str, Enum):
    FULL = "full"
    INSTALLMENT = "installment"
    
class PaymentStatus(str, Enum):
    CREATED = "created"
    PROCESSING = "processing"
    HOLD = "hold"
    SUCCESS = "success"
    FAILURE = "failure"
    REVERSED = "reversed"
    EXPIRED = "expired"

class PCHPaymentStatus(str, Enum):
    FAIL = "FAIL"
    SUCCESS = "SUCCESS"
    IN_PROCESS = "IN_PROCESS"
    
class PaymentSubStatus(str, Enum):
    ACTIVE = "ACTIVE" # Замовлення завершено, товар видано, ПЧ активна
    SUCCESS = "SUCCESS" # SUCCESS response order/confirm
    DONE = "DONE" # ПЧ повністю сплачена клієнтом
    RETURNED = "RETURNED" # Товар повернено, гроші повернуто клієнту
    WAITING_FOR_CLIENT = "WAITING_FOR_CLIENT" # Очікування підтвердження клієнта в застосунку Монобанку
    WAITING_FOR_STORE_CONFIRM = "WAITING_FOR_STORE_CONFIRM" # Клієнт підтвердив - можна видавати товар
    CLIENT_NOT_FOUND = "CLIENT_NOT_FOUND" # Клієнта не знайдено або він не є клієнтом Монобанку
    EXCEEDED_SUM_LIMIT = "EXCEEDED_SUM_LIMIT" # Клієнт перевищив ліміт на ПЧ
    EXISTS_OTHER_OPEN_ORDER = "EXISTS_OTHER_OPEN_ORDER" # У клієнта є інше незавершене замовлення в ПЧ
    NOT_ENOUGH_MONEY_FOR_INIT_DEBIT = "NOT_ENOUGH_MONEY_FOR_INIT_DEBIT" # Недостатньо коштів для першого платежу
    REJECTED_BY_CLIENT = "REJECTED_BY_CLIENT" # Клієнт відхилив ПЧ
    PAY_PARTS_ARE_NOT_ACCEPTABLE = "PAY_PARTS_ARE_NOT_ACCEPTABLE" # Неприйнятна кількість платежів зі сторони магазину
    FRAUD_REJECTED = "FRAUD_REJECTED" # Замовлення відхилено системою запобігання шахрайству
    RESTRICTED_BY_RISKS = "RESTRICTED_BY_RISKS" # Обмеження системи управління ризиками
    CLIENT_PUSH_TIMEOUT = "CLIENT_PUSH_TIMEOUT" # Клієнт не відповів протягом 15 хвилин
    REJECTED_BY_STORE = "REJECTED_BY_STORE" # Магазин скасував замовлення
    FAIL = "FAIL" # Внутрішня помилка банку
    

class OrderBase(SQLModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    
    email: str
    delivery_address: Address = Field(sa_type=PydanticJSONType(Address))
    billing_address: Address | None = Field(sa_type=PydanticJSONType(Address), default=None)
    shipping_method: ShippingMethods
    payment_method: PaymentMethods
    mailing: bool = Field(default=False)
    comment: str | None
    payment_status: PaymentStatus = Field(default="created")
    pch_order_id: uuid.UUID | None = Field(default=None, index=True, unique=True)
    pch_sub_status: PaymentSubStatus | None = Field(default=None)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    modified_date: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    currency: Currency
    
    personalized_postcard: PersonalizedPostcardBase | None = Field(
        sa_type=PydanticJSONType(PersonalizedPostcardBase),
        default=None
    )
    
    @model_validator(mode='before')
    @classmethod
    def validate_to_json(cls, value):
        return json.loads(value) if isinstance(value, str) else value

class OrderCreateBase(OrderBase):
    basketOrder: list[OrderCreateBasketItem] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_installment_payment(self) -> Self:
        if self.payment_method == PaymentMethods.INSTALLMENT:
            if self.currency != Currency.UAH:
                raise ValueError(
                    "Installment payments are available only in UAH"
                )

            self.delivery_address.phone = normalize_ua_phone(
                self.delivery_address.phone
            )

        return self
    
class OrderCreate(OrderCreateBase):
    postcard_image: UploadFile | None = File(default=None)
    
class Order(OrderBase, table=True):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    
    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    modified_date: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    invoiceId: str | None = Field(index=True, unique=True, default=None)
    basketOrder: list[OrderBasketItem] = Field(sa_type=PydanticJSONListType(OrderBasketItem))
    postcard_image: PostcardImage | None = Relationship(
        back_populates="order",
        cascade_delete=True
    )
    amount: Decimal = Field(ge=1.00, nullable=False)

class OrderPublic(OrderBase):
    id: uuid.UUID
    invoiceId: str | None = None
    created_at: datetime
    modified_date: datetime
    basketOrder: list[OrderBasketItem]
    postcard_image: PostcardImage | None = None
    amount: Decimal

class OrdersPublic(SQLModel):
    data: list[OrderPublic]
    count: int

class MerchantPaymentInfo(SQLModel):
  reference: str
  destination: str
  comment: str | None = Field(default=None)
  customerEmails: list[str]
  basketOrder: list[PaymentBasketItem]

class PaymentCreate(SQLModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    
    amount: int
    ccy: int # 980 | 840 | 978  (UAH | USD | EUR)
    merchantPaymInfo: MerchantPaymentInfo = Field(sa_type=PydanticJSONType(MerchantPaymentInfo))
    redirectUrl: str | None = Field(default=None)
    webHookUrl: str | None = Field(default=None)
    validity: int | None = Field(default=None) # Строк дії в секундах, за замовчуванням рахунок перестає бути дійсним через 24 години
    paymentType: str | None = Field(default='debit') # "debit" | "hold" Для значення hold термін складає 9 днів. Якщо через 9 днів холд не буде фіналізовано — він скасовується
    qrId: str | None = Field(default=None) # Ідентифікатор QR-каси для встановлення суми оплати на існуючих QR-кас
    code: str | None = Field(default=None) # Код терміналу субмерчанта, з апі “Список субмерчантів”.
    displayType: str | None = Field(default=None)
    # saveCardData: None | SaveCardData

class MonobankCreateAcquiringResponse(SQLModel):
    invoiceId: str
    pageUrl: str
    

class OrderAcquiringCreateResponse(SQLModel):
    payment_method: Literal["full"] = "full"
    pageUrl: str


class OrderInstallmentCreateResponse(SQLModel):
    payment_method: Literal["installment"] = "installment"
    order_id: uuid.UUID


OrderCreateResponse = Annotated[
    OrderAcquiringCreateResponse | OrderInstallmentCreateResponse,
    Field(discriminator="payment_method"),
]


class InvoiceSourceType(str, Enum):
    INTERNET = "INTERNET"
    STORE = "STORE"
    CHECKOUT = "CHECKOUT"
    MARKETPLACE = "MARKETPLACE"

class InstallmentPaymentInvoice(SQLModel):
    number: str = Field(min_length=1, max_length=2147483647)
    date: Date
    # date: Date = Field(default_factory=date.today)
    source: InvoiceSourceType = Field(default=InvoiceSourceType.INTERNET)

class InvoiceAvailableProgram(SQLModel):
    type: str = Field(default="payment_installments")
    available_parts_count: list[int] = Field(default_factory=lambda: [4])

class PCHBasketItem(SQLModel):
    name: str = Field(min_length=1, max_length=500)
    count: int = Field(ge=1)
    sum: Decimal = Field(ge=0.01)
    
    @field_serializer("sum", when_used="json")
    def serialize_sum(self, value: Decimal) -> float:
        return float(value)
    
UA_Phone = Annotated[
    str,
    AfterValidator(normalize_ua_phone),
]
    
class InstallmentPaymentCreate(SQLModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    
    store_order_id: uuid.UUID
    client_phone: UA_Phone
    total_sum: Decimal = Field(ge=2)
    invoice: InstallmentPaymentInvoice = Field(sa_type=PydanticJSONType(InstallmentPaymentInvoice))
    available_programs: list[InvoiceAvailableProgram]
    products: list[PCHBasketItem]
    result_callback: str | None = Field(default=None)

    @field_serializer("total_sum", when_used="json")
    def serialize_total_sum(self, value: Decimal) -> float:
        return float(value)
    
class InstallmentPaymentOrderConfirm(SQLModel):
    order_id: uuid.UUID
    
class InstallmentPaymentCheckPaid(SQLModel):
    order_id: uuid.UUID
    
class InstallmentPaymentGetData(SQLModel):
    order_id: uuid.UUID

class InstallmentPaymentRejectOrder(SQLModel):
    order_id: uuid.UUID 
    
class InstallmentPaymentReturnOrder(SQLModel):
    order_id: uuid.UUID
    sum: Decimal = Field(ge=2)
    store_return_id: str = Field(min_length=1)
    return_money_to_card: bool

class PCHPaymentResponse(SQLModel):
    order_id: uuid.UUID
    
class PCHPaymentCheckPaidResponse(SQLModel):
    fully_paid: bool
    bank_can_return_money_to_card: bool
    
class PCHPaymentStateRequest(SQLModel):
    order_id: uuid.UUID

class PCHPaymentReturnResponse(SQLModel):
    status: str

class PCHPaymentStateResponse(SQLModel):
    order_id: uuid.UUID
    state: PCHPaymentStatus
    order_sub_state: PaymentSubStatus
    message: str | None = None


class PCHPaymentOrderConfirmResponse(PCHPaymentStateResponse): 
    pass

class MONOPCHErrorResponse(BaseModel):
    message: str
    
    
class PCHPaymentRejectResponse(PCHPaymentStateResponse):
    pass

class OrderReverseList(SQLModel):
    sum: int
    timestamp: datetime

class PCHPaymentGetDataResponse(SQLModel):
    total_sum: Decimal
    source: InvoiceSourceType
    invoice_number: str
    invoice_date: Date = Field()
    point_id: str
    store_order_id: str
    create_timestamp: datetime
    reverse_list: list[OrderReverseList]
    maskedCard: str
    iban: str

class PCHPaymentCallback(SQLModel):
    order_id: uuid.UUID
    state: PCHPaymentStatus
    order_sub_state: PaymentSubStatus

class OrderPaymentStatus(SQLModel):
    payment_status: PaymentStatus
    pch_sub_status: PaymentSubStatus | None = None

# Generic message
class Message(SQLModel):
    message: str


# JSON payload containing access token
class Token(SQLModel):
    access_token: str
    token_type: str = "bearer"


# Contents of JWT token
class TokenPayload(SQLModel):
    sub: str | None = None


class NewPassword(SQLModel):
    token: str
    new_password: str = Field(min_length=8, max_length=40)


class MONOPCHAPIError(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message
        super().__init__(message)