import type { OrderCreateBasketItem } from "@/client"
import type { CartItem } from "@/client/types/cart"

export function serializeCheckoutCart(
  items: CartItem[],
): OrderCreateBasketItem[] {
  return items.map((item): OrderCreateBasketItem => {
    if (item.type === "product") {
      return {
        type: "product",
        id: item.productId,
        qty: item.qty,
        size: item.size,
        attachment: item.attachment,
      }
    }

    return {
      type: "gift",
      id: item.giftId,
      qty: item.qty,
      certificate_type: item.certificateType,
      custom_price: item.customPrice,
      custom_price_currency: item.customPriceCurrency,
    }
  })
}