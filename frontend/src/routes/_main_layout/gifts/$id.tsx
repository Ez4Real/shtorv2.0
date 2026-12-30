import { Box, Button, Container, Flex, Image, Input, List, RadioGroup, Spinner, Text, useBreakpointValue, VStack } from "@chakra-ui/react"
import { createFileRoute } from "@tanstack/react-router"
import { useEffect, useState } from 'react';
import type { Swiper as SwiperCore } from "swiper";
import { useRef } from "react";

import Breadcrumbs from "@/components/Common/Breadcrumbs";
import { useTranslation } from "react-i18next";
import { OpenAPI, GiftsService, ProductsService, CertificateType } from "@/client";
import { useQuery } from "@tanstack/react-query";
import { TranslatableDescription, TranslatableTitle } from "@/components/Common/SwitchLocalization";
import { useCurrency } from "@/contexts/CurrencyContext";
import ProductCard from "@/components/Product/Card";
import { useCart } from "@/contexts/CartContext";
import { Field } from "@/components/ui/field";

import { Swiper, SwiperSlide } from 'swiper/react';
import { FreeMode, Navigation, Thumbs, Pagination, Scrollbar } from 'swiper/modules';
import type * as swiper from 'swiper'
import 'swiper/css'
import 'swiper/css/free-mode'
import 'swiper/css/thumbs'
import { createGiftCartItem } from "@/serializers/cart";


export const Route = createFileRoute("/_main_layout/gifts/$id")({
  component: GiftDetails,
})


function getGiftQueryOptions({ id }: { id: string }) {
  return {
    queryFn: () => GiftsService.readGiftById({ id }),
    queryKey: ["gifts", { id }]
  }
}

function getProductsQueryOptions() {
  return {
    queryFn: () => ProductsService.readProducts({
      limit: 8
    }),
    queryKey: ["products"]
  }
}


type certificateType = "physical" | "digital"
type PriceOption = "small" | "large" | "custom"
type CurrencyCode = "uah" | "usd" | "eur"

type Prices = Record<`price_${CurrencyCode}`, number>

export const giftPriceOptions: Record<"small" | "large", Prices> = {
  small: {
    price_uah: 5000,
    price_usd: 150,
    price_eur: 150,
  },
  large: {
    price_uah: 10000,
    price_usd: 300,
    price_eur: 300,
  },
}

const giftAmountLimits = {
  uah: { min: 3333, max: 100000 },
  usd: { min: 100, max: 3000 },
  eur: { min: 100, max: 3000 },
}

function GiftDetails() {
  const { id } = Route.useParams<{ id: string }>()
  const { t, i18n } = useTranslation()
  const { currency } = useCurrency()
  const { addItem } = useCart()
  const [certificateType, setCertificateType] = useState<certificateType>("digital")
  const [priceOption, setPriceOption] = useState<PriceOption | null>(null)
  
  const [customAmount, setCustomAmount] = useState("")

  const currencyCode = currency.code as CurrencyCode
  const priceKey = `price_${currencyCode}` as const
  const { min, max } = giftAmountLimits[currencyCode]

  const amount =
    priceOption === "custom"
      ? Number(customAmount)
      : priceOption
        ? giftPriceOptions[priceOption][priceKey]
        : null
  
  
  const isValidAmount =
    amount !== null &&
    Number.isFinite(amount) &&
    amount >= min &&
    amount <= max


  const mappedPriceOptions = (
    ["small", "large", "custom"] as const
  ).map((option) => ({
    value: option,
    label:
      option === "custom"
        ? t("Gifts.details.amount.custom.label")
        : `${currency.symbol}${giftPriceOptions[option][priceKey]}`,
  }))

  const certificateTypes: CertificateType[] = [
    "physical",
    "digital",
  ]



  const { data: gift, isPending: isGiftPending } = useQuery({
    ...getGiftQueryOptions({ id: id }),
  })


  const { data: productsData, isPending: isProductsPending } = useQuery({
    ...getProductsQueryOptions(),
  })

  const products = productsData?.data


  // useEffect(() => {
  //   setPriceOption(null)
  //   setAmount(null)
  // }, [currency.code])
  useEffect(() => {
    setPriceOption(null)
    setCustomAmount("")
  }, [currency.code])



  const titleKey = `title_${i18n.language}` as TranslatableTitle;
  const descriptionKey = `description_${i18n.language}` as TranslatableDescription;
  const [thumbsSwiper, setThumbsSwiper] = useState<swiper.Swiper | null>(null);
  const isMobile = useBreakpointValue({ base: true, md: false });
  const swiperRef = useRef<SwiperCore | null>(null)

  // const certificateTypes = {
  //   "physical": {
  //     value: "physical",
  //     label: t("Gifts.details.certificate.physical")
  //   },
  //   "digital": {
  //     value: "digital",
  //     label: t("Gifts.details.certificate.digital")
  //   }
  // }

  // const priceOptions = [
  //   {
  //     value: {
  //       uah: "5000",
  //       usd: "150",
  //       eur: "150",
  //     },
  //   },
  //   {
  //     value: {
  //       uah: "10000",
  //       usd: "300",
  //       eur: "300",
  //     },
  //   },
  //   { value: "custom", label: "Other amount" }
  // ]

  // const mappedPriceOptions = priceOptions.map((opt) => {
  //   if (opt.value === "custom") {
  //     return {
  //       label: t("Gifts.details.amount.custom.label"),
  //       value: "custom",
  //     }
  //   }

  //   if (typeof opt.value === "object" && opt.value !== null) {
  //     const amountValue = opt.value[currency.code as keyof typeof opt.value]
  //     return {
  //       label: `${currency.symbol}${amountValue}`,
  //       value: amountValue,
  //     }
  //   }

  //   return {
  //     label: "",
  //     value: "",
  //   }
  // })

  // useEffect(() => {
  //   setAmount(null)
  // }, [currency])

  const handleAddToCart = () => {
    if (!gift || !isValidAmount || amount === null) return

    addItem(
      createGiftCartItem(gift, {
        certificateType,
        customPrice: amount,
        customPriceCurrency: currencyCode,
      })
    )

    setCertificateType("digital")
    setPriceOption(null)
    setCustomAmount("")
  }


  return (
    <Container
      pr={["16px", "16px", "48px", "48px"]}
      pl={["16px", "16px", "48px", "48px"]}
    >
      {isGiftPending ? (
        <Flex justify="center" align="center" height="100vh">
          <Spinner size="xl" saturate="1s" color="ui.main" />
        </Flex>
      ) : (
        gift && (
          <>
            <Breadcrumbs
              items={[
                { path: "/gifts", name: "GIFTS" },
                { path: `/gifts/${gift.id}`, name: `${gift[titleKey]}` },
              ]}
            />
            <Flex
              justifyContent="space-between"
              flexDirection={{ base: "column", sm: "column", md: "column", lg: "unset" }}
              gap={["24px", "24px", "272px", "272px",]}
            >
              <Flex
                direction={{
                  base: "column",
                  sm: "row",
                  md: "row",
                  lg: "row"
                }}
              >
                {!isMobile && (
                  <Box h="600px" w="96px" overflow="hidden">
                    <Swiper
                      onSwiper={setThumbsSwiper}
                      direction="vertical"
                      slidesPerView={6}
                      modules={[FreeMode, Thumbs, Scrollbar]}
                      scrollbar={{ draggable: true }}
                      freeMode={true}
                      style={{ height: '100%' }}
                    >
                      <>
                        {gift.images.map((image, index) => (
                          <SwiperSlide key={index}>
                            <Image
                              h="85px"
                              objectFit="cover"
                              src={`${OpenAPI.BASE}/media/${image.url}`}
                            />
                          </SwiperSlide>
                        ))}
                      </>
                    </Swiper>
                  </Box>
                )}

                <Box
                  w={["100%", "100%", "412px", "412px"]}
                  position="relative"
                >
                  <Swiper
                    thumbs={{ swiper: thumbsSwiper && !thumbsSwiper.destroyed ? thumbsSwiper : null }}
                    modules={[FreeMode, Thumbs, Pagination]}
                    pagination={isMobile ? { clickable: true } : false}
                  >
                    <>
                      {gift.images.map((image, index) => (
                        <SwiperSlide key={index}>
                          <Image
                            src={`${OpenAPI.BASE}/media/${image.url}`}
                          />
                        </SwiperSlide>
                      ))}
                    </>
                  </Swiper>
                </Box>
              </Flex>
              <Box
                w={["100%", "100%", "50%", "50%"]}
              >
                <Box w="fit-content">

                  <Text
                    fontSize="24px"
                    lineHeight="30px"
                    mb="24px"
                    textTransform="uppercase"
                  >{gift[titleKey]}
                  </Text>

                  <VStack
                    alignItems="flex-start"
                    gapY={["12px", "12px", "12px", "16px"]}
                  >
                    <Text
                      fontSize="16px"
                      lineHeight="20px"
                      fontWeight="400"
                    >{t("Gifts.details.description.label")}</Text>

                    <List.Root
                      ml="1.5rem"
                      w={["320px"]}
                      fontSize="16px"
                      lineHeight="20px"
                      css={{
                        '& li': {
                          _marker: { color: "black" },
                        },
                      }}
                    >
                      {gift[descriptionKey].split('\n').map((line, index) => (
                        <List.Item key={index}>{line}</List.Item>
                      ))}
                    </List.Root>

                    <Text
                      fontSize="16px"
                      lineHeight="20px"
                      fontWeight="400"
                    >{t("Gifts.details.certificate.label")}</Text>
                  </VStack>


                  <RadioGroup.Root
                    // defaultValue="digital"
                    value={certificateType}
                    onValueChange={(e) => {
                      setCertificateType(e.value as certificateType)
                    }}
                    pl="9px"
                    mt="18px"
                  >
                    <VStack
                      gap="10px"
                      alignItems="flex-start"
                    >
                      {certificateTypes.map((type) => (
                        <RadioGroup.Item
                          key={type}
                          value={type}
                          gap="7px"
                        >
                          <RadioGroup.ItemHiddenInput />
                          <RadioGroup.ItemIndicator
                            border="1px solid #000000"
                            w="10px"
                            h="10px"
                            backgroundColor="ui.white"
                            color="ui.main"
                            mb="-1px"
                          />
                          <RadioGroup.ItemText
                            fontSize="16px"
                            fontWeight="400"
                          >
                            {t(`Gifts.details.certificate.${type}`)}
                          </RadioGroup.ItemText>

                        </RadioGroup.Item>
                      ))}
                    </VStack>
                  </RadioGroup.Root>

                  <RadioGroup.Root
                    value={priceOption}
                    onValueChange={(e) => {
                      setPriceOption(e.value as PriceOption)
                      setCustomAmount("")
                    }}
                    pl="9px"
                    mt="18px"
                  >
                    <VStack gap="10px" alignItems="flex-start">
                      {mappedPriceOptions.map((option) => (
                        <RadioGroup.Item
                          key={option.value}
                          value={option.value}
                          gap="7px"
                        >
                          <RadioGroup.ItemHiddenInput />
                          <RadioGroup.ItemIndicator
                            border="1px solid #000000"
                            w="10px"
                            h="10px"
                            backgroundColor="ui.white"
                            color="ui.main"
                            mb="-1px"
                          />
                          <RadioGroup.ItemText fontSize="16px" fontWeight="400">
                            {option.label}
                          </RadioGroup.ItemText>
                        </RadioGroup.Item>
                      ))}
                    </VStack>
                  </RadioGroup.Root>

                  {priceOption === "custom" && (
                    <Field
                      required
                      invalid={customAmount !== "" && !isValidAmount}
                      errorText={t("Gifts.details.amount.custom.errorText", {
                        min,
                        max,
                        currency: currency.symbol,
                      })}
                      w="100%"
                      mt={["12px", "12px", "24px", "24px"]}
                    >
                      <Input
                        type="number"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        min={min}
                        max={max}
                        step="0.01"
                        variant="flushed"
                        placeholder={t("Gifts.details.amount.custom.placeholder")}
                        borderColor="black"
                        fontSize="12px"
                        h="19px"
                      />
                    </Field>
                  )}

                  <Button
                    disabled={!isValidAmount}
                    onClick={handleAddToCart}
                    w="100%"
                    marginTop="24px"
                    color="ui.main"
                    backgroundColor="ui.white"
                    borderColor="ui.main"
                    borderRadius="0"
                    maxW={["100%", "100%", "363px", "363px"]}
                    h="32px"
                    // onClick={
                    //   () => {
                    //     addItem({
                    //       ...pickGiftData(gift, amount, currency.code),
                    //       type: "gift",
                    //       certificate_type: certificateType
                    //     })
                    //     setCertificateType("digital")
                    //     setPriceOption(null)
                    // }}
                  >
                    {t("Product.addToCart")}
                  </Button>
                </Box>
              </Box>
            </Flex>
          </>
        )
      )}

      <Box
        pt={["83px", "83px", "83px", "133px"]}
        pb={["114px", "114px", "114px", "208px"]}
      >
        <Text
          mb="32px"
          fontWeight="400"
          fontSize="16px"
        >
          {t("Product.suggestions")}
        </Text>

        <Swiper
          onSwiper={(swiper) => (swiperRef.current = swiper)}
          modules={[Navigation]}
          slidesPerView={4}
          spaceBetween="24px"
          rewind={true}
          breakpoints={{
            0: { slidesPerView: 2 },
            768: { slidesPerView: 2 },
            1024: { slidesPerView: 4 },
          }}
        >

          {isProductsPending ? (
            <Flex justify="center" align="center" height="100vh">
              <Spinner size="xl" saturate="1s" color="ui.main" />
            </Flex>
          ) : (
            products?.map((product, index) => (
              <SwiperSlide key={index}>
                <ProductCard
                  product={product}
                  displayProductPrice={false}
                  titleFontSize="16px"
                  titleLineHeight="20px"
                />
              </SwiperSlide>
            ))
          )}
          <Box
            mt="32px"
            display={["block", "block", "none", "none"]}
            onClick={() => swiperRef.current?.slideNext()}
          >
            <Image
              src="/assets/icons/arrow-right.svg"
              alt="Next Slide"
              w="46px"
            />
          </Box>
        </Swiper>
      </Box>
    </Container>
  )
}