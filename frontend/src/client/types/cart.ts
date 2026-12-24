import type { Currency } from "@/contexts/CurrencyContext"
import type { ProductAttachmentType } from "@/client"

type CurrencyCode = Currency["code"]

export type CartItemDisplay = {
  title_en: string
  title_uk: string

  description_en?: string | null
  description_uk?: string | null

  category?: {
    title_en: string
    title_uk: string
  } | null

  image: string

  price_uah: number
  price_usd: number
  price_eur: number
}

type CartItemBase = {
  id: string
  qty: number
  display: CartItemDisplay
}

export type ProductCartItem = CartItemBase & {
  type: "product"
  productId: string
  size?: string | null
  attachment: ProductAttachmentType | null
}

export type GiftCertificateType = "physical" | "digital"

export type GiftCartItem = CartItemBase & {
  type: "gift"
  giftId: string
  certificateType?: GiftCertificateType | null

  customPrice?: number | null
  customPriceCurrency?: CurrencyCode | null
}

export type CartItem = ProductCartItem | GiftCartItem

export type Price = {
  price_uah: number | string
  price_usd: number | string
  price_eur: number | string
}
