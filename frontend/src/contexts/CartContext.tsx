import { createContext, useContext, useState, type ReactNode } from 'react'
// import {
//   OpenAPI,
//   ProductPublic,
//   GiftCartItem,
//   ProductCartItem_Input,
//   GiftPublic,
//   OrderBasketItem
// } from '@/client'
// import { ProductCartItem, ProductCartItemAttachment } from '@/client/types/cart'
// import { Currency } from './CurrencyContext'
import { TranslatablePrice } from '@/components/Common/SwitchLocalization'
import type { CartItem } from '@/client/types/cart'
import type { Currency } from "./CurrencyContext"

interface CartContextType {
  isOpen: boolean
  setIsOpen: (value: boolean) => void
  items: CartItem[]
  addItem: (item: CartItem) => void
  removeItem: (id: string) => void
  updateQuantity: (id: string, quantity: number) => void
  clearCart: () => void
  getCartTotal: (currency: Currency) => number
}


const CartContext = createContext<CartContextType | null>(null)

const isSameItem = (a: CartItem, b: CartItem) => {
  if (a.type !== b.type) return false

  if (a.type === 'product' && b.type === 'product') {
    return (
      a.productId === b.productId &&
      a.size === b.size &&
      a.attachment === b.attachment
    )
  }
  if (a.type === 'gift' && b.type === 'gift') {
    return (
      a.giftId === b.giftId &&
      a.certificateType === b.certificateType &&
      a.customPrice === b.customPrice
      // && a.customPriceCurrency === b.customPriceCurrency
    )
  }
  return false
}

// export const pickProductData = (product: ProductPublic) => ({
//   id: product.id,
//   title_en: product.title_en,
//   title_uk: product.title_uk,
//   description_en: product.description_en,
//   description_uk: product.description_uk,
//   category: product.category,
//   collection: product.collection,
//   created_at: product.created_at,
//   price_uah: product.price_uah,
//   price_usd: product.price_usd,
//   price_eur: product.price_eur,
//   preorder: product.preorder,
//   images: product.images,
// })

// export function pickGiftData(
//   gift: GiftPublic,
//   customPrice: number | null = null,
//   currencyCode: "uah" | "usd" | "eur" = "usd"
// ) {
//   const RATE = 33.33333333333333

//   const isCustom = gift.dynamic_price && customPrice

//   const price_uah = isCustom
//     ? currencyCode === "uah"
//       ? Math.round(customPrice!)
//       : Math.round(customPrice! * RATE)
//     : gift.price_uah;

//   const price_usd = isCustom
//     ? currencyCode === "uah"
//       ? Math.round(customPrice! / RATE)
//       : Math.round(customPrice!)
//     : gift.price_usd;

//   const price_eur = price_usd

//   const data = {
//     id: gift.id,
//     title_en: gift.title_en,
//     title_uk: gift.title_uk,
//     description_en: gift.description_en,
//     description_uk: gift.description_uk,
//     price_uah,
//     price_usd,
//     price_eur,
//     created_at: gift.created_at,
//     images: gift.images,
//   }

//   return data
// }


export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [items, setItems] = useState<CartItem[]>([]) 

  const addItem = (item: CartItem) => {
    setItems((prev) => {
      const existing = prev.find((current) =>
        isSameItem(current, item)
      )
      
      if (!existing) return [...prev, item]

      return prev.map((current) => 
        current.id === existing.id
          ? { ...current, qty: current.qty + item.qty }
          : current
      )
    })

    setIsOpen(true)
  }

  // const getCartTotal = (currency: Currency) => {
  //   const key = `price_${currency.code}` as TranslatablePrice
  //   return items.reduce((sum, item) => {
  //     const base = item.data[key] ?? 0
  //     const extra =
  //       item.data.type === "product" && item.data.attachment
  //         ? item.data.attachment[key] ?? 0
  //         : 0
  //     return sum + (base + extra) * (item.qty ?? 1)
  //   }, 0)
  // }

  // const addItem = (
  //   input: ProductCartItem_Input | GiftCartItem,
  //   quantity: number = 1
  // ) => {
  //   const newItem: OrderBasketItem = {
  //     data: input,
  //     name: input.title_en,
  //     icon: `${OpenAPI.BASE}/media/${input.images[0].url}`,
  //     code: "123",
  //     id: crypto.randomUUID(),
  //     qty: quantity
  //   }
  //   setItems(prev => {
  //     const match = prev.find(item => isSameItem(item, newItem))
  //     if (match) {
  //       return prev.map(item =>
  //         isSameItem(item, newItem)
  //           ? { ...item, qty: (item.qty ?? 1) + (newItem.qty ?? 1) }
  //           : item
  //       )
  //     }
  //     return [...prev, newItem]
  //   })
  //   setIsOpen(true)
  // }


  const removeItem = (id: string) => {
    setItems((prev) => prev.filter(item => item.id !== id))
  }

  const updateQuantity = (id: string, qty: number) => {
    if (!Number.isInteger(qty) || qty < 1) return

    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, qty } : item
      )
    )
  }


  // const updateQuantity = (id: string, quantity: number) =>
  //   setItems(prev =>
  //     prev.map(item => (item.id === id ? { ...item, qty: quantity } : item))
  //   )

  const clearCart = () => setItems([])


  const getCartTotal = (currency: Currency): number => {
    const priceKey = `price_${currency.code}` as TranslatablePrice
    
    return items.reduce(
      (total, item) =>
        total + item.display[priceKey] * item.qty,
      0
    )
  }

  return (
    <CartContext.Provider
      value={{
        isOpen,
        setIsOpen,
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        getCartTotal,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export const useCart = () => {
  const context = useContext(CartContext)

  if (!context) {
    throw new Error('useCart must be used within a CartProvider')
  }
  
  return context
}