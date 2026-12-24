import { Link as RouterLink, createFileRoute } from "@tanstack/react-router"
import { useTranslation } from "react-i18next";
import { Currency, OrdersService, PchService, OpenAPI, PaymentMethods, PchPchOrderConfirmData, ApiError, PchPchOrderRejectData } from "@/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { currencyList } from "@/contexts/CurrencyContext";
import { Badge, Box, Container, Flex, Grid, GridItem, Image, Spinner, Text, VStack, Button, useClipboard, Separator } from "@chakra-ui/react";
import { useColorModeValue } from "@/components/ui/color-mode";
import { getItemPrice, handleError } from "@/utils";
import { FiDownload, FiCopy, FiCheck } from "react-icons/fi";
import { TranslatableTitle } from "@/components/Common/SwitchLocalization";
import useCustomToast from "@/hooks/useCustomToast";
export const Route = createFileRoute("/_layout/admin/orders/$id")({
  component: Order,
})


function getOrderQueryOptions({ id }: { id: string }) {
  return {
    queryFn: () => OrdersService.readOrder({ id }),
    queryKey: ["orders", { id }]
  }
}


function Order() {
  const { id } = Route.useParams<{ id: string }>()
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const { showSuccessToast } = useCustomToast()
  const scrollbarColor = useColorModeValue("ui.main", "ui.dim")
  const titleKey = `title_${i18n.language}` as TranslatableTitle

  const { data: order, isPending } = useQuery({
    ...getOrderQueryOptions({ id: id }),
  })
  const content = order?.personalized_postcard?.content
  const { copy, copied } = useClipboard({
    value: content,
  })


  const mutationConfirm = useMutation({
    mutationFn: (data: PchPchOrderConfirmData) =>
      PchService.pchOrderConfirm(data),
    onSuccess: () => {
      showSuccessToast("Installment payment confirmed successfully")
    },
    onError: (err: ApiError) => handleError(err),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["orders", { id }] })
    },
  })

  const onConfirm = () => {
    mutationConfirm.mutate({ orderId: id })
  }


  const mutationReject = useMutation({
    mutationFn: (data: PchPchOrderRejectData) =>
      PchService.pchOrderReject(data),
    onSuccess: () => {
      showSuccessToast("Installment payment rejected successfully")
    },
    onError: (err: ApiError) => handleError(err),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["orders", { id }] })
    },
  })

  const onReject = () => {
    mutationReject.mutate({ orderId: id })
  }


  if (!order) return null
  

  const downloadPostcardImage = async () => {
    const url = `${OpenAPI.BASE}/media${order?.postcard_image?.url}`

    const response = await fetch(url)
    const blob = await response.blob()
    const blobUrl = window.URL.createObjectURL(blob)

    const a = document.createElement("a")
    a.href = blobUrl
    a.download = "postcard.jpg"

    document.body.appendChild(a)
    a.click()
    a.remove()

    window.URL.revokeObjectURL(blobUrl)
  }
  
  return (
    <Container
      maxW="full"
      // mt={["1.5rem", "1.5rem", "1.5rem", "1.5rem"]}
    >
      {isPending ? (
        <Flex justify="center" align="center" height="100vh">
          <Spinner size="xl" saturate="1s" color="ui.main" />
        </Flex>
      ) : (
        <>
          <Flex justify="space-between" align="center" mt={2}>
            <Text
              fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
              fontSize="12px"
              fontWeight="700"
              textTransform="uppercase"
              letterSpacing="0.05em"
              color="#A0AEC0"
              display="inline-flex"
              gap={1}
            >
              Order ID:
              <Text color="teal">
                {order.id}
              </Text>
            </Text>
            <Badge
              bg="#8c9baeba"
              color={`paymentStatus.${order.payment_status}`}
              borderRadius="8px"
              fontSize={[".675em", ".675em", "1em", "1em"]}
              fontWeight="bold"
              letterSpacing="0.075em"
              size={["sm", "sm", "md", "md"]}
              textTransform="uppercase"
            >
              {order.payment_status}
            </Badge>
          </Flex>
          <Flex
            justify="space-between"
            align="start"
            mt={2}
            direction={["column", "row", "row", "row"]}
          >
            <Text
              fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
              fontSize="12px"
              fontWeight="700"
              textTransform="uppercase"
              letterSpacing="0.05em"
              color="#A0AEC0"
              display="inline-flex"
              gap={1}
            >
              PCH Order ID:
              <Text color="teal">
                {order.pch_order_id}
              </Text>
            </Text>
            <Text
              color="gray.500"
              fontSize={["12px", "12px", "16px", "16px"]}
              display="inline-flex"
              gap={1}
            >
              Created:
              <Text color="teal">
                {new Date(order.created_at).toLocaleString()}
              </Text>
            </Text>
          </Flex>
          <Flex
            justify="space-between"
            align="start"
            mt={2}
            direction={["column", "row", "row", "row"]}
          >
            <Text
              fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
              fontSize="12px"
              fontWeight="700"
              textTransform="uppercase"
              letterSpacing="0.05em"
              color="#A0AEC0"
              display="inline-flex"
              gap={1}
            >
              Invoice ID:
              <Text color="teal">
                {order.invoiceId}
              </Text>
            </Text>
             <Text
              color="gray.500"
              fontSize={["10px", "10px", "14px", "14px"]}
              display="inline-flex"
              gap={1}
            >
              Modified:
              <Text color="teal">
                {new Date(order.modified_date).toLocaleString()}
              </Text>
            </Text>
          </Flex>

          <Box border="1px solid" borderRadius="12px" mt="1rem">
            <Grid
              display={["flex", "grid"]}
              flexDirection={["column", "row"]}
              templateColumns={`1fr 1fr${order.billing_address ? " 1fr" : ""}`}
            >


              {/* Customer Info */}
              <GridItem>
                <VStack align="start" p="1rem" gapY={2}>
                  <Text fontSize="lg" fontWeight="bold">
                    Customer Info:
                  </Text>
                  <Flex w="100%" alignItems="center" justifyContent="space-between">
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Name:
                    </Text>
                    <Text>
                      {order.delivery_address.first_name} {order.delivery_address.last_name}
                    </Text>
                  </Flex>
                  <Flex w="100%" alignItems="center" justifyContent="space-between">
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Email:
                    </Text>
                    <Text>{order.email}</Text>
                  </Flex>
                  <Flex w="100%" alignItems="center" justifyContent="space-between">
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Phone:
                    </Text>
                    <Text>{order.delivery_address.phone}</Text>
                  </Flex>
                  <Flex w="100%" alignItems="center" justifyContent="space-between">
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Mailing:
                    </Text>
                    <Flex gap={2}>
                      <Box
                        w="2"
                        h="2"
                        borderRadius="50%"
                        bg={order.mailing ? "ui.success" : "ui.danger"}
                        alignSelf="center"
                      />
                      {order.mailing ? "Active" : "Inactive"}
                    </Flex>
                  </Flex>
                </VStack>
              </GridItem>
              {/* Delivery Info */}
              <GridItem>
                <VStack align="start" p="1rem" gapY={2}>
                  <Text fontSize="lg" fontWeight="bold">
                    Delivery Address:
                  </Text>
                  <Flex w="100%" alignItems="center" justifyContent="space-between">
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Shipping Method: 
                    </Text>
                    <Text>
                      {t(`Orders.shipping-method.${order.shipping_method}`)}
                    </Text>
                  </Flex>
                  <Flex w="100%" alignItems="center" justifyContent="space-between">
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Country:
                    </Text>
                    <Text>{order.delivery_address.country}</Text>
                  </Flex>
                  <Flex w="100%" alignItems="center" justifyContent="space-between">
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      City:
                    </Text>
                    <Text>{order.delivery_address.city}</Text>
                  </Flex>
                  <Flex
                    w="100%"
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Street Adress:
                    </Text>
                    <Text>{order.delivery_address.address}</Text>
                  </Flex>
                  { order.delivery_address.additional && (
                    <Flex
                      w="100%"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <Text
                        fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                        fontSize="12px"
                        fontWeight="700"
                        textTransform="uppercase"
                        letterSpacing="0.05em"
                        color="#A0AEC0"
                      >
                        {t("Checkout.delivery.suite")}
                      </Text>
                      <Text>{order.delivery_address.additional}</Text>
                    </Flex>
                  )}
                  <Flex
                    w="100%"
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <Text
                      fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                      fontSize="12px"
                      fontWeight="700"
                      textTransform="uppercase"
                      letterSpacing="0.05em"
                      color="#A0AEC0"
                    >
                      Postal Code:
                    </Text>
                    <Text>{order.delivery_address.postal_code}</Text>
                  </Flex>
                </VStack>
              </GridItem>
              {/* Delivery Info */}
              {order.billing_address && (
                <GridItem>
                  <VStack align="start" p="1rem" gapY={2}>
                    <Text fontSize="lg" fontWeight="bold">
                      Billing Address:
                    </Text>
                    <Flex w="100%" alignItems="center" justifyContent="space-between">
                      <Text
                        fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                        fontSize="12px"
                        fontWeight="700"
                        textTransform="uppercase"
                        letterSpacing="0.05em"
                        color="#A0AEC0"
                      >
                        Country:
                      </Text>
                      <Text>{order.billing_address.country}</Text>
                    </Flex>
                    <Flex w="100%" alignItems="center" justifyContent="space-between">
                      <Text
                        fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                        fontSize="12px"
                        fontWeight="700"
                        textTransform="uppercase"
                        letterSpacing="0.05em"
                        color="#A0AEC0"
                      >
                        City:
                      </Text>
                      <Text>{order.billing_address.city}</Text>
                    </Flex>
                    <Flex
                      w="100%"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <Text
                        fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                        fontSize="12px"
                        fontWeight="700"
                        textTransform="uppercase"
                        letterSpacing="0.05em"
                        color="#A0AEC0"
                      >
                        Street Adress:
                      </Text>
                      <Text>{order.billing_address.address}</Text>
                    </Flex>
                    { order.billing_address.additional && (
                      <Flex
                        w="100%"
                        alignItems="center"
                        justifyContent="space-between"
                      >
                        <Text
                          fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                          fontSize="12px"
                          fontWeight="700"
                          textTransform="uppercase"
                          letterSpacing="0.05em"
                          color="#A0AEC0"
                        >
                          {t("Checkout.delivery.suite")}
                        </Text>
                        <Text>{order.billing_address.additional}</Text>
                      </Flex>
                    )}
                    <Flex
                      w="100%"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <Text
                        fontFamily='-apple-system, BlinkMacSystemFont, "Segoe UI"'
                        fontSize="12px"
                        fontWeight="700"
                        textTransform="uppercase"
                        letterSpacing="0.05em"
                        color="#A0AEC0"
                      >
                        Postal Code:
                      </Text>
                      <Text>{order.billing_address.postal_code}</Text>
                    </Flex>
                  </VStack>
                </GridItem>
              )}
              </Grid>

              <Separator />

              <Grid
                display={["flex", "grid"]}
                flexDirection={["column", "row"]}
                templateColumns="1fr auto 1fr"
                alignItems="stretch"
                p="1rem 0"
              >
                <GridItem>
                  <Flex
                    w="100%"
                    alignItems="center"
                    justifyContent="space-between"
                    p="0 1rem"
                  >
                    <Text fontSize="lg" fontWeight="bold">
                      Payment Method:
                    </Text>
                    <Badge
                      size="lg"
                      fontSize={["16px", "16px", "20px", "20px"]}
                      color="teal"
                      textTransform="capitalize"
                    >
                      {order.payment_method}
                    </Badge>
                  </Flex>
                  {order.payment_method === "installment" as PaymentMethods && (
                    <Flex
                      w="100%" 
                      alignItems="center"
                      justifyContent="space-between"
                      p="1rem 1rem 0"
                    >
                      <Text
                        fontSize="md"
                      >
                        {order.pch_sub_status} <span
                          style={{fontWeight: "bold"}}>Actions
                        </span>
                      </Text>
                      <Flex gapX="1rem">
                        <Button 
                          onClick={onConfirm}
                          disabled={
                            order.pch_sub_status !== "WAITING_FOR_STORE_CONFIRM" || 
                            mutationConfirm.isPending
                          }
                          loading={mutationConfirm.isPending}
                          size="sm"
                        >Confirm</Button>
                        <Button
                          onClick={onReject}
                          disabled={
                            order.pch_sub_status !== "WAITING_FOR_STORE_CONFIRM" || 
                            mutationReject.isPending
                          }
                          loading={mutationReject.isPending}
                          size="sm"
                          variant="outline"
                          colorPalette="red"
                        >Reject</Button>
                      </Flex>
                    </Flex>
                  )}
                </GridItem>

                <GridItem display={["none", "flex"]} justifyContent="center">
                  <Separator
                    orientation="vertical"
                    borderColor="gray.200"
                  />
                </GridItem>

                <GridItem
                  pt={["1rem", 0, 0, 0]}
                  display="flex"
                  alignItems="center"
                >
                  <Flex
                    w="100%"
                    alignItems="center"
                    justifyContent="space-between"
                    p="0 1rem"
                  >
                    <Text fontSize="lg" fontWeight="bold">
                      Total Amount:
                    </Text>
                    <Text fontSize="xl" fontWeight="bold">
                      {order.currency.toUpperCase()} - {currencyList[order.currency as Currency].symbol}{order.amount}
                    </Text>
                  </Flex>
                </GridItem>
              </Grid>
            {/* </Grid> */}
            
            
          </Box>

          {order.comment && (
            <Text mt={4}>
              <Text
                as="span"
                fontSize="lg"
                fontWeight="bold"
                mr="1rem"
              >
                Comment: 
              </Text>{order.comment}
            </Text>
          )}

          {/* Order Items */}
          <Text fontSize="lg" fontWeight="bold" mt={4}>
            Products:
          </Text>
          <Grid
            gridTemplateColumns={["1fr", "1fr 1fr 1fr"]}
            gap={4}
            py=".5rem"
            css={{
              // !!! temp scrollbar
              "::WebkitScrollbarThumb ": {
                background: scrollbarColor,
              },
            }}
          >
            {order.basketOrder.map((item, index) => (
              <Flex
                key={index}
                borderWidth="1px"
                borderRadius="md"
                w="100%"
                align="center"
                position="relative"
                overflow="hidden"
              >
                {item.data.type === "gift" && (
                  <Badge
                    position="absolute"
                    zIndex={1}
                    top={0}
                    right={0}
                    colorPalette={item.data.certificate_type === "digital" ? "teal" : "orange"}
                    opacity={.875}
                    borderRadius={"0 0 0 0.375rem"}
                  >{item.data.certificate_type}</Badge>
                )}
                <RouterLink
                  from="/"
                  to={`${item.data.type === "product" ? "/products" : "/gifts"}/$id`} 
                  params={{ id: item.id }}
                  hash="root"
                >

                  <Box
                    boxSize="140px"
                    minW="90px"
                    position="relative"
                  >
                    <Image
                      w="100%"
                      h="100%"
                      src={`${OpenAPI.BASE}/media/${item.icon}`}
                      objectFit="cover"
                      borderRadius="md"
                    />
                    {item.data.type === "product" && item.data.preorder && (
                      <Badge
                        position="absolute"
                        top="6px"
                        left="6px"
                        p="2px 4px"
                        borderRadius={6}
                        colorPalette="whiteAlpha"
                        color="black"
                        background="white"
                        fontSize={["10px", "10px", "12px", "12px"]}
                        fontWeight="300"
                      >
                        Pre-order
                      </Badge>
                    )}
                  </Box>
                </RouterLink>
                <Box p=".5rem 1rem" maxW="350px">
                  <Text fontWeight="bold">
                    {item.data[titleKey]}
                  </Text>
                  <Text>
                    Price: {currencyList[order.currency].symbol}{getItemPrice(item.data, currencyList[order.currency])}
                    {item.data.type === "product" && item.data.attachment && (
                        <span> + {getItemPrice(item.data.attachment, currencyList[order.currency])} ({item.data.attachment.name})</span>
                      )}
                  </Text>
                  <Text>
                    Qty: {item.qty} {item.unit}
                  </Text>
                  {item.data.type == "product" && (
                    <Text>
                      Size: {item.data.size}
                    </Text>
                  )}
                </Box>
              </Flex>
            ))}
          </Grid>

          {order.personalized_postcard && (
            <>
              <Text fontSize="lg" fontWeight="bold" mt={4}>
                Postcard:
              </Text>
              <Box
                py=".5rem"
              >
                <Flex
                  direction={["column", "row", "row", "row"]}
                  borderWidth="1px"
                  borderRadius="md"
                  w="100%"
                  align="center"
                  position="relative"
                  overflow="hidden"
                >
                  <Box
                    position="relative"
                    w={["full", "full", "auto", "auto"]}
                    h="-webkit-fill-available"
                  >
                    <Box
                      maxW="165px"
                      minW="130px"
                      >
                      <Image
                        w="100%"
                        h="100%"
                        src={`${OpenAPI.BASE}/media/${order?.postcard_image?.url}`}
                        objectFit="cover"
                        borderLeftRadius="md"
                        />
                    </Box>
                    <Button
                      size={["xs", "xs", "2xs", "2xs"]}
                      p={0}
                      position="absolute"
                      right={1}
                      top={1}
                      onClick={downloadPostcardImage}
                    >
                      <FiDownload />
                    </Button>
                  </Box>
                  <Flex
                    direction="column"
                    borderInlineWidth="1px"
                    h="-webkit-fill-available"
                    w="full"
                    px={2}
                    py={1}
                    justify="space-between"
                    position="relative"
                  >
                    <Button
                      size={["xs", "xs", "2xs", "2xs"]}
                      p={0}
                      position="absolute"
                      right={1}
                      top={1}
                      onClick={copy}
                    >
                      {copied ? <FiCheck /> : <FiCopy />}
                    </Button>
                    <Text color="#A0AEC0">Content: </Text>
                    <Flex
                      flex={1}
                      align="center"
                      justify="center"
                    >
                      <Text>{content}</Text>
                    </Flex>
                  </Flex>
                  <Flex
                    direction={["row", "column", "column", "column"]}
                    h="-webkit-fill-available"
                    w={["full", "auto", "auto", "auto"]}
                    px={2}
                    py={1}
                    // justify="space-between"
                    align="center"
                  >
                    <Text
                      color="#A0AEC0"
                      alignSelf="flex-start"
                    >Language: </Text>
                    <Flex
                      flex={1}
                      align="center"
                      justify="center"
                    >
                      <Text>{t(`Admin.Orders.postcard-locales.${order.personalized_postcard.language}`)}</Text>
                    </Flex>
                  </Flex>
                </Flex>
              </Box>
            </>
          )}

        </>
      )}
    </Container>
  )
}