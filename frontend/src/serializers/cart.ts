import type { ProductPublic, GiftPublic } from "@/client"
import { ProductCartItem, GiftCartItem, GiftCertificateType } from '@/client/types/cart'
import { ProductCartItemAttachment } from "@/client/types/product"
import { CurrencyCode } from "@/contexts/CurrencyContext"

type Prices = Pick<
  ProductPublic,
  "price_uah" | "price_usd" | "price_eur"
>

type ProductSelection = {
  size?: string | null
  attachment?: ProductCartItemAttachment | null
}

export const attachmentPrices: Record<ProductCartItemAttachment, Prices> = {
  "no-attachment": {
    price_uah: 0,
    price_usd: 0,
    price_eur: 0
  },
  "silver-chain": {
    price_uah: 1000,
    price_usd: 30,
    price_eur: 30
  },
  "silver-orbit": {
    price_uah: 3200,
    price_usd: 90,
    price_eur: 90
  }
}

export function createProductCartItem(
  product: ProductPublic,
  selection: ProductSelection = {},
): ProductCartItem {
  const { size, attachment = "no-attachment" } = selection
  const prices = attachmentPrices[attachment ?? "no-attachment"]

  return {
    id: crypto.randomUUID(),
    type: "product",
    productId: product.id,
    qty: 1,

    size: size ?? null,
    attachment: attachment === "no-attachment" ? null : attachment,

    display: {
      title_en: product.title_en,
      title_uk: product.title_uk,
      description_en: product.description_en,
      description_uk: product.description_uk,
      
      category: {
        title_en: product.category.title_en,
        title_uk: product.category.title_uk,
      },
      
      image: product.images[0]?.url ?? "",

      price_uah: product.price_uah + prices.price_uah,
      price_usd: product.price_usd + prices.price_usd,
      price_eur: product.price_eur + prices.price_eur,
    },
  }
}


type GiftCurrencyPrices = Record<`price_${CurrencyCode}`, number>

const UAH_RATE = 100 / 3

export function getGiftPrices(
  amount: number,
  currency: CurrencyCode,
): GiftCurrencyPrices {
  const usdAmount =
    currency === "uah" ? amount / UAH_RATE : amount

  return {
    price_uah:
      currency === "uah"
        ? Math.round(amount)
        : Math.round(usdAmount * UAH_RATE),

    price_usd: Math.round(usdAmount),
    price_eur: Math.round(usdAmount),
  }
}


type GiftSelection = {
  certificateType: GiftCertificateType
  customPrice: number
  customPriceCurrency: "uah" | "usd" | "eur"
}

export function createGiftCartItem(
  gift: GiftPublic,
  selection: GiftSelection,
): GiftCartItem {
  const { customPrice, customPriceCurrency } = selection

  if (!Number.isFinite(customPrice) || customPrice <= 0) {
    throw new Error("Invalid gift amount")
  }

  return {
    id: crypto.randomUUID(),
    type: "gift",
    giftId: gift.id,
    qty: 1,

    certificateType: selection.certificateType,
    customPrice,
    customPriceCurrency,

    display: {
      title_en: gift.title_en,
      title_uk: gift.title_uk,
      description_en: gift.description_en,
      description_uk: gift.description_uk,

      image: gift.images[0]?.url ?? "",

      ...getGiftPrices(customPrice, customPriceCurrency),
    },
  }
}