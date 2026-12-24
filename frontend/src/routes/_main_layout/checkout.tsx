import {
  ApiError,
  OpenAPI,
  Body_orders_create_order,
  OrdersService,
  ShippingMethods,
  PaymentMethods
} from "@/client"
import ProductCounter from "@/components/Common/ProductCounter"
import {
  TranslatableDescription,
  TranslatableTitle
} from "@/components/Common/SwitchLocalization"
import { InputGroup } from "@/components/ui/input-group"
import { useCart } from "@/contexts/CartContext"
import { useCurrency } from "@/contexts/CurrencyContext"
import { getItemPrice, handleError } from "@/utils"
import { Box, Button, Checkbox, Container, createListCollection, Flex, Grid, Image, Input, Mark, Portal, RadioGroup, Select, StackSeparator, Text, VStack } from "@chakra-ui/react"
import { useMutation } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { createFileRoute } from "@tanstack/react-router"
import { Field } from "@/components/ui/field"
import { useEffect, useState } from "react"
import countries from "i18n-iso-countries"
import en from "i18n-iso-countries/langs/en.json"
import { Controller, FieldErrors, FormProvider, SubmitHandler, useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { FiMail, FiSearch } from "react-icons/fi"
import PersonalizedPostcard from "@/components/PersonalizedPostcard"
import { CustomAsterix } from "@/components/ui/custom-asterix"
import { CartItem } from "@/client/types/cart"
import { serializeCheckoutCart } from "@/serializers/checkout"


export const Route = createFileRoute("/_main_layout/checkout")({
  component: Checkout,
})


function Checkout() {
  const { t, i18n } = useTranslation()
  const { items, getCartTotal } = useCart()
  const { currency } = useCurrency()
  const navigate = useNavigate()
  countries.registerLocale(en)

  const [suite, setSuite] = useState<boolean>(false)
  const [billing, setBilling] = useState<string>("same")
  const titleKey = `title_${i18n.language}` as TranslatableTitle
  const descriptionKey = `description_${i18n.language}` as TranslatableDescription
  const subtotal = getCartTotal(currency)
  const delivery = {
    "uah": 2300,
    "usd": 45,
    "eur": 45,
  }

  const getDeliveryCost = (method: string): number => {
    return method === "nova_post" ? 0 : delivery[currency.code]
  }

  const methods = useForm<Body_orders_create_order>({
    mode: "onBlur",
    criteriaMode: "all",
    shouldUnregister: false,
    shouldFocusError: true,
    defaultValues: {
      order: {
        email: "",
        delivery_address: {
          country: "",
          first_name: "",
          last_name: "",
          address: "",
          postal_code: "",
          city: "",
          phone: "",
        },
        billing_address: {
          country: "",
          first_name: "",
          last_name: "",
          address: "",
          postal_code: "",
          city: "",
          phone: "",
        },
        personalized_postcard: null,
        shipping_method: "ups_express",
        payment_method: "full",
        mailing: false,
        comment: "",
        payment_status: "created",
        currency: currency.code,
        basketOrder: []
      },
      postcard_image: undefined
    },
  })

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    control,
    formState: { errors },
  } = methods


  const countriesToExclude = ["RU", "BY", "KP"]

  const countryOptions = Object.entries(
    countries.getNames("en", { select: "official" })
  ).filter(([code]) => !countriesToExclude.includes(code))
    .map(([code, name]) => ({
      value: code,
      label: name,
    }))
    .sort((a, b) => a.label.localeCompare(b.label))

  const countryCollection = createListCollection({
    items: countryOptions,
  })

  const shippingMethod = watch("order.shipping_method")
  const shippingCost = getDeliveryCost(shippingMethod)
  const total = subtotal + shippingCost

  const mutation = useMutation({
    mutationFn: (data: Body_orders_create_order) =>
      OrdersService.createOrder({
        formData: {
          ...data,
          order: {
            ...data.order,
            basketOrder: serializeCheckoutCart(items),
            currency: currency.code
          }
        }
      }),
    onSuccess: (response) => {
      if (response.payment_method === "full") {
        window.location.assign(response.pageUrl)
        return
      }

      if (response.payment_method === "installment") {
        navigate({
          to: "/checkout/payment-pending",
          search: { orderId: response.order_id },
          replace: true
        })
      }
      },
      onError: (err: ApiError) => {
        handleError(err)
      },
  })


  const onSubmit: SubmitHandler<Body_orders_create_order> = (data) => {
    mutation.mutate(data)
  }


  useEffect(() => {
    setValue("order.currency", currency.code)
  }, [currency])

  useEffect(() => {
    setValue("order.currency", currency.code)
  }, [currency])

  useEffect(() => {
    if (billing === "same") {
      setValue("order.billing_address", null)
    }
  }, [billing])

  const billingAdress = [
    { value: "same", label: t("Checkout.billingAddress.same") },
    { value: "different", label: t("Checkout.billingAddress.different") },
  ]

  const shippings = [
    { value: "ups_express", label: t(`Orders.shipping-method.ups_express`), price: "$45" },
    { value: "nova_post", label: t(`Orders.shipping-method.nova_post`), price: "Free" },
  ]

  const paymentMethods = [
    { value: "full", label: t(`Checkout.paymentMethod.full`) },
    { value: "installment", label: t(`Checkout.paymentMethod.installment`) },
  ]

  useEffect(() => {
    if (items.length === 0) {
      navigate({
        from: "/checkout",
        to: "/shop",
        search: { page: 1 },
        hash: "root"
      })
    }
  }, [items, navigate])

  const onInvalidAdditionalFields = (errors: FieldErrors<Body_orders_create_order>) => {
    if (errors.postcard_image) {
      document
        .getElementById("postcard-upload-section")
        ?.scrollIntoView({ block: "center" })
      return
    }
  }

  return (
    <Container
      maxW="100vw"
      mb="238px"
      p={0}
      paddingInline={["16px", "16px", "46px", "46px"]}
    >
      <FormProvider {...methods}>
        <form onSubmit={handleSubmit(onSubmit, onInvalidAdditionalFields)}>

          <Grid
            templateColumns={["repeat(1, 1fr)", "repeat(1, 1fr)", "repeat(1, 1fr)", "repeat(2, 1fr)"]}
            gapX={["0", "0", "172px", "172px"]}
          >
            <VStack
              alignItems="flex-start"
              gap={0}
            >
              <Text
                fontSize="24px"
                lineHeight="30px"
                fontWeight={["400", "400", "300", "300"]}
              >
                {t("Checkout.contact.title")}
              </Text>

              <Field
                required
                invalid={!!errors.order?.email}
                errorText={errors.order?.email?.message}
                w="100%"
                mt={["12px", "12px", "16px", "16px"]}
              >
                <Input
                  id="email"
                  {...register("order.email", {
                    required: t("Checkout.emailRequired")
                  })}
                  type="email"
                  placeholder="Email"
                  borderColor="ui.greyBorder"
                  h="42px"
                />
                <CustomAsterix
                  fieldId="order.email"
                />
              </Field>

              <Controller
                control={control}
                name="order.mailing"
                render={({ field }) => (
                  <Field
                    invalid={!!errors.order?.mailing}
                    errorText={errors.order?.mailing?.message}
                    disabled={field.disabled}
                  >
                    <Checkbox.Root
                      checked={field.value}
                      onCheckedChange={({ checked }) => field.onChange(checked)}
                      mt={["10px", "10px", "12px", "12px"]}
                      gap="2px"
                    >
                      <Checkbox.HiddenInput />
                      <Checkbox.Control
                        boxSize={["16px", "16px", "20px", "20px"]}
                        m="4px"
                        p="1px"
                        rounded="4px"
                        colorPalette="teal"
                        color={field.value ? "white" : "black"}
                      >
                        <FiMail />
                      </Checkbox.Control >
                      <Checkbox.Label
                        fontWeight="300"
                      >
                        {t("Checkout.contact.newsletter")}
                      </Checkbox.Label>
                    </Checkbox.Root>
                  </Field>
                )}
              />

              <PersonalizedPostcard />

              <Text
                mt="24px"
                fontSize="24px"
                lineHeight="30px"
                fontWeight={["400", "400", "300", "300"]}
              >
                {t("Checkout.delivery.title")}
              </Text>

              <Field
                invalid={!!errors.order?.delivery_address?.country}
                errorText={errors.order?.delivery_address?.country?.message}
                mt={["12px", "12px", "16px", "16px"]}
              >
                <Controller
                  control={control}
                  name="order.delivery_address.country"
                  rules={{ required: t("Checkout.countryRequired") }}
                  render={({ field }) => (
                    <Select.Root
                      name={field.name}
                      onValueChange={(e) => {
                        field.onChange(e.items?.[0]?.label)
                        field.onBlur()
                      }}
                      onInteractOutside={() => field.onBlur()}
                      collection={countryCollection}
                    >
                      <Select.HiddenSelect />
                      <CustomAsterix
                        fieldId="order.delivery_address.country"
                      />
                      <Select.Control>
                        <Select.Trigger borderColor="ui.greyBorder">
                          <Select.ValueText
                            placeholder={t("Checkout.delivery.country")}
                          />
                        </Select.Trigger>
                        <Select.IndicatorGroup>
                          <Select.Indicator />
                        </Select.IndicatorGroup>
                      </Select.Control>
                      <Portal>
                        <Select.Positioner>
                          <Select.Content>
                            {countryOptions.map((country) => (
                              <Select.Item item={country} key={country.value}>
                                {country.label}
                                <Select.ItemIndicator />
                              </Select.Item>
                            ))}
                          </Select.Content>
                        </Select.Positioner>
                      </Portal>
                    </Select.Root>
                  )}
                />
              </Field>

              <Flex
                w="100%"
                direction={["column", "column", "row", "row"]}
                gap="8px"
                mt={["10px", "10px", "12px", "12px"]}
              >
                <Field
                  required
                  invalid={!!errors.order?.delivery_address?.first_name}
                  errorText={errors.order?.delivery_address?.first_name?.message}
                  w="100%"
                >
                  <Input
                    id="delivery_address.first_name"
                    {...register("order.delivery_address.first_name", {
                      required: t("Checkout.firstNameRequired")
                    })}
                    placeholder={t("Checkout.delivery.firstName")}
                    borderColor="ui.greyBorder"
                    type="text"
                    h="42px"
                  />
                  <CustomAsterix
                    fieldId="order.delivery_address.first_name"
                  />
                </Field>
                <Field
                  required
                  invalid={!!errors.order?.delivery_address?.last_name}
                  errorText={errors.order?.delivery_address?.last_name?.message}
                  w="100%"
                >
                  <Input
                    id="delivery_address.last_name"
                    {...register("order.delivery_address.last_name", {
                      required: t("Checkout.lastNameRequired")
                    })}
                    placeholder={t("Checkout.delivery.lastName")}
                    borderColor="ui.greyBorder"
                    type="text"
                    h="42px"
                  />
                  <CustomAsterix
                    fieldId="order.delivery_address.last_name"
                  />
                </Field>
              </Flex>

              <Field
                required
                invalid={!!errors.order?.delivery_address?.address}
                errorText={errors.order?.delivery_address?.address?.message}
                mt={["10px", "10px", "12px", "12px"]}
              >
                <InputGroup
                  endElement={<FiSearch />}
                  w="full"
                >
                  <Input
                    id="delivery_address.address"
                    {...register("order.delivery_address.address", {
                      required: t("Checkout.addressRequired")
                    })}
                    placeholder={t("Checkout.delivery.address")}
                    type="text"
                    borderColor="ui.greyBorder"
                    h="42px"
                  />
                </InputGroup>
                <CustomAsterix
                  fieldId="order.delivery_address.address"
                />

              </Field>


              {suite ? (
                <Field
                  invalid={!!errors.order?.delivery_address?.additional}
                  errorText={errors.order?.delivery_address?.additional?.message}
                  w="100%"
                  mt={["10px", "10px", "12px", "12px"]}
                >
                  <Input
                    id="delivery_address.additional"
                    {...register("order.delivery_address.additional")}
                    placeholder={t("Checkout.delivery.suite")}
                    borderColor="ui.greyBorder"
                    type="text"
                    h="42px"
                  />
                </Field>
              ) : (
                <Button
                  mt={["10px", "10px", "12px", "12px"]}
                  variant="plain"
                  w="auto"
                  h="24px"
                  gapX="2px"
                  paddingInline="4px"
                  fontWeight="300"
                  onClick={() => setSuite(true)}
                >
                  <Box p="7px">
                    <Image src="/assets/icons/add.svg" boxSize="10px" />
                  </Box>
                  {t("Checkout.delivery.addSuite")}
                </Button>
              )}

              <Flex
                w="100%"
                direction={["column", "column", "row", "row"]}
                gap="8px"
                mt={["10px", "10px", "12px", "12px"]}
              >
                <Field
                  required
                  invalid={!!errors.order?.delivery_address?.postal_code}
                  errorText={errors.order?.delivery_address?.postal_code?.message}
                  w="100%"
                >
                  <Input
                    id="delivery_address.postal_code"
                    {...register("order.delivery_address.postal_code", {
                      required: t("Checkout.postalCodeRequired")
                    })}
                    placeholder={t("Checkout.delivery.postalCode")}
                    borderColor="ui.greyBorder"
                    type="text"
                    h="42px"
                  />
                  <CustomAsterix
                    fieldId="order.delivery_address.postal_code"
                  />
                </Field>
                <Field
                  invalid={!!errors.order?.delivery_address?.city}
                  errorText={errors.order?.delivery_address?.city?.message}
                  w="100%"
                >
                  <Input
                    id="delivery_address.city"
                    {...register("order.delivery_address.city", {
                      required: t("Checkout.cityRequired")
                    })}
                    placeholder={t("Checkout.delivery.city")}
                    borderColor="ui.greyBorder"
                    type="text"
                    h="42px"
                  />
                  <CustomAsterix
                    fieldId="order.delivery_address.city"
                  />
                </Field>
              </Flex>

              <Field
                invalid={!!errors.order?.delivery_address?.phone}
                errorText={errors.order?.delivery_address?.phone?.message}
                w="100%"
                mt={["10px", "10px", "12px", "12px"]}
              >
                <Input
                  id="delivery_address.phone"
                  {...register("order.delivery_address.phone", {
                    required: t("Checkout.phoneRequired"),
                    minLength: 7,
                    maxLength: 20
                  })}
                  placeholder={t("Checkout.delivery.phone")}
                  borderColor="ui.greyBorder"
                  type="text"
                  h="42px"
                />
                <CustomAsterix
                  fieldId="order.delivery_address.phone"
                />
              </Field>

              <VStack
                w="full"
                alignItems="flex-start"
              >
                <Text
                  fontSize="24px"
                  lineHeight="30px"
                  mt={["16px", "16px", "24px", "24px"]}
                >
                  {t("Checkout.shippingMethod")}
                </Text>

                <Controller
                  name="order.shipping_method"
                  control={control}
                  render={({ field }) => (
                    <RadioGroup.Root
                      w="100%"
                      variant="subtle"
                      mt="12px"
                      name={field.name}
                      value={field.value}
                      onValueChange={({ value }) => {
                        setValue("order.shipping_method", value as ShippingMethods)
                      }}
                      defaultValue="ups_express"

                    >
                      <VStack
                        separator={
                          <StackSeparator marginBlock="0 !important" />
                        }
                        alignItems="flex-start"
                        gap="6"
                        border=".5px solid #3A3A3A"
                        borderRadius="4px"
                      >
                        {shippings.map((shipping) => (
                          <RadioGroup.Item
                            w="100%"
                            key={shipping.value}
                            value={shipping.value}
                            p="10px 12px"
                            border="none"
                            borderRadius="inherit"
                            _checked={{
                              bg: "ui.lightBlue"
                            }}
                          >
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator
                              border="1px solid black"
                              boxSize="10px"
                              bg="transparent"
                            />
                            <RadioGroup.ItemText
                              w="full"
                              display="flex"
                              justifyContent="space-between"
                              fontWeight="300"
                            >
                              <Text>{shipping.label}</Text>
                              <Text>{shipping.price}</Text>
                            </RadioGroup.ItemText>
                          </RadioGroup.Item>
                        ))}
                      </VStack>
                    </RadioGroup.Root>
                  )}
                />
              </VStack>


              <VStack
                w="full"
                alignItems="flex-start"
              >
                <Text
                  fontSize="24px"
                  lineHeight="30px"
                  mt={["16px", "16px", "24px", "24px"]}
                >
                  {t("Checkout.paymentMethod.title")}
                </Text>

                <Controller
                  name="order.payment_method"
                  control={control}
                  render={({ field }) => (
                    <RadioGroup.Root
                      w="100%"
                      variant="subtle"
                      mt="12px"
                      name={field.name}
                      value={field.value}
                      onValueChange={({ value }) => {
                        setValue("order.payment_method", value as PaymentMethods)
                      }}
                      defaultValue="full"

                    >
                      <VStack
                        separator={
                          <StackSeparator marginBlock="0 !important" />
                        }
                        alignItems="flex-start"
                        gap="6"
                        border=".5px solid #3A3A3A"
                        borderRadius="4px"
                      >
                        {paymentMethods.map((payment) => (
                          <RadioGroup.Item
                            w="100%"
                            key={payment.value}
                            value={payment.value}
                            p="10px 12px"
                            border="none"
                            borderRadius="inherit"
                            _checked={{
                              bg: "ui.lightBlue"
                            }}
                          >
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator
                              border="1px solid black"
                              boxSize="10px"
                              bg="transparent"
                            />
                            <RadioGroup.ItemText
                              w="full"
                              display="flex"
                              justifyContent="space-between"
                              fontWeight="300"
                            >
                              <Text>{payment.label}</Text>
                            </RadioGroup.ItemText>
                          </RadioGroup.Item>
                        ))}
                      </VStack>
                    </RadioGroup.Root>
                  )}
                />
              </VStack>

              <VStack>
                <Text
                  fontSize="24px"
                  lineHeight="30px"
                  mt={["16px", "16px", "24px", "24px"]}
                >
                  {t("Checkout.billingAddress.title")}
                </Text>
              </VStack>
              <RadioGroup.Root
                w="100%"
                variant="subtle"
                mt="12px"
                onValueChange={({ value }) => {
                  if (value !== null) setBilling(value)
                }}
                defaultValue="same"

              >
                <VStack
                  separator={
                    <StackSeparator marginBlock="0 !important" />
                  }
                  alignItems="flex-start"
                  gap="6"
                  border=".5px solid #3A3A3A"
                  borderTopRadius="4px"
                  borderBottomRadius={billing === "different" ? "0" : "4px"}
                >
                  {billingAdress.map((item) => (
                    <RadioGroup.Item
                      w="100%"
                      key={item.value}
                      value={item.value}
                      p="10px 12px"
                      border="none"
                      borderRadius="inherit"
                      _checked={{
                        bg: "ui.lightBlue"
                      }}
                    >
                      <RadioGroup.ItemHiddenInput />
                      <RadioGroup.ItemIndicator
                        border="1px solid black"
                        boxSize="10px"
                        bg="transparent"
                      />
                      <RadioGroup.ItemText>{item.label}</RadioGroup.ItemText>
                    </RadioGroup.Item>
                  ))}
                </VStack>
              </RadioGroup.Root>

              {billing === "different" &&
                <VStack
                  bg="ui.lightBlue"
                  p="12px"
                  w="full"
                  gap={["10px", "10px", "12px", "12px"]}
                  alignItems="flex-start"
                  border="1px solid #DEDEDE"
                  borderTopRadius={0}
                  borderBottomRadius="6px"
                >
                  <Field
                    invalid={!!errors.order?.billing_address?.country}
                    errorText={errors.order?.billing_address?.country?.message}
                    mt={["12px", "12px", "16px", "16px"]}
                  >
                    <Controller
                      control={control}
                      name="order.billing_address.country"
                      rules={{ required: t("Checkout.countryRequired") }}
                      render={({ field }) => (
                        <Select.Root
                          name={field.name}
                          onValueChange={(e) => {
                            field.onChange(e.items?.[0]?.label)
                            field.onBlur()
                          }}
                          onInteractOutside={() => field.onBlur()}
                          collection={countryCollection}
                        >
                          <Select.HiddenSelect />
                          <CustomAsterix
                            fieldId="order.billing_address.country"
                            zIndex={1}
                          />
                          <Select.Control>
                            <Select.Trigger
                              bg="white"
                              borderColor="ui.greyBorder"
                            >
                              <Select.ValueText
                                placeholder={t("Checkout.delivery.country")}
                              />
                            </Select.Trigger>
                            <Select.IndicatorGroup>
                              <Select.Indicator />
                            </Select.IndicatorGroup>
                          </Select.Control>
                          <Portal>
                            <Select.Positioner>
                              <Select.Content>
                                {countryOptions.map((country) => (
                                  <Select.Item item={country} key={country.value}>
                                    {country.label}
                                    <Select.ItemIndicator />
                                  </Select.Item>
                                ))}
                              </Select.Content>
                            </Select.Positioner>
                          </Portal>
                        </Select.Root>
                      )}
                    />
                  </Field>

                  <Flex
                    w="100%"
                    direction={["column", "column", "row", "row"]}
                    gap="8px"
                  >
                    <Field
                      required
                      invalid={!!errors.order?.billing_address?.first_name}
                      errorText={errors.order?.billing_address?.first_name?.message}
                      w="100%"
                    >
                      <Input
                        id="billing_address.first_name"
                        {...register("order.billing_address.first_name", {
                          required: t("Checkout.firstNameRequired")
                        })}
                        variant="subtle"
                        placeholder={t("Checkout.delivery.firstName")}
                        border=".5px solid"
                        borderColor="ui.greyBorder"
                        borderRadius="4px"
                        type="text"
                        h="42px"
                      />
                      <CustomAsterix
                        fieldId="order.billing_address.first_name"
                        zIndex={0}
                      />
                    </Field>
                    <Field
                      invalid={!!errors.order?.billing_address?.last_name}
                      errorText={errors.order?.billing_address?.last_name?.message}
                      w="100%"
                    >
                      <Input
                        id="billing_address.last_name"
                        {...register("order.billing_address.last_name", {
                          required: t("Checkout.lastNameRequired")
                        })}
                        variant="subtle"
                        placeholder={t("Checkout.delivery.lastName")}
                        border=".5px solid"
                        borderColor="ui.greyBorder"
                        borderRadius="4px"
                        type="text"
                        h="42px"
                      />
                      <CustomAsterix
                        fieldId="order.billing_address.last_name"
                        zIndex={0}
                      />
                    </Field>
                  </Flex>

                  <Field
                    required
                    invalid={!!errors.order?.billing_address?.address}
                    errorText={errors.order?.billing_address?.address?.message}
                  >
                    <InputGroup
                      endElement={<FiSearch />}
                      w="full"
                    >
                      <Input
                        id="billing_address.address"
                        {...register("order.billing_address.address", {
                          required: t("Checkout.addressRequired")
                        })}
                        variant="subtle"
                        placeholder={t("Checkout.delivery.address")}
                        type="text"
                        h="42px"
                        border=".5px solid"
                        borderColor="ui.greyBorder"
                        borderRadius="4px"

                      />
                    </InputGroup>
                    <CustomAsterix
                      fieldId="order.billing_address.address"
                      zIndex={0}
                    />
                  </Field>

                  {suite ? (
                    <Field
                      invalid={!!errors.order?.billing_address?.additional}
                      errorText={errors.order?.billing_address?.additional?.message}
                      w="100%"
                    >
                      <Input
                        id="billing_address.additional"
                        {...register("order.billing_address.additional")}
                        variant="subtle"
                        placeholder={t("Checkout.delivery.suite")}
                        border=".5px solid"
                        borderColor="ui.greyBorder"
                        borderRadius="4px"
                        type="text"
                        h="42px"
                      />
                    </Field>
                  ) : (
                    <Button
                      variant="plain"
                      w="auto"
                      h="24px"
                      gapX="2px"
                      paddingInline="4px"
                      fontWeight="300"
                      onClick={() => setSuite(true)}
                    >
                      <Box p="7px">
                        <Image src="/assets/icons/add.svg" boxSize="10px" />
                      </Box>
                      {t("Checkout.delivery.addSuite")}
                    </Button>
                  )}

                  <Flex
                    w="100%"
                    direction={["column", "column", "row", "row"]}
                    gap="8px"
                  >
                    <Field
                      required
                      invalid={!!errors.order?.billing_address?.postal_code}
                      errorText={errors.order?.billing_address?.postal_code?.message}
                      w="100%"
                    >
                      <Input
                        id="billing_address.postal_code"
                        {...register("order.billing_address.postal_code", {
                          required: t("Checkout.postalCodeRequired")
                        })}
                        variant="subtle"
                        placeholder={t("Checkout.delivery.postalCode")}
                        border=".5px solid"
                        borderColor="ui.greyBorder"
                        borderRadius="4px"
                        type="text"
                        h="42px"
                      />
                      <CustomAsterix
                        fieldId="order.billing_address.postal_code"
                        zIndex={0}
                      />
                    </Field>
                    <Field
                      required
                      invalid={!!errors.order?.billing_address?.city}
                      errorText={errors.order?.billing_address?.city?.message}
                      w="100%"
                    >
                      <Input
                        id="billing_address.city"
                        {...register("order.billing_address.city", {
                          required: t("Checkout.cityRequired")
                        })}
                        variant="subtle"
                        placeholder={t("Checkout.delivery.city")}
                        border=".5px solid"
                        borderColor="ui.greyBorder"
                        borderRadius="4px"
                        type="text"
                        h="42px"
                      />
                      <CustomAsterix
                        fieldId="order.billing_address.city"
                        zIndex={0}
                      />
                    </Field>
                  </Flex>

                  <Field
                    required
                    invalid={!!errors.order?.billing_address?.phone}
                    errorText={errors.order?.billing_address?.phone?.message}
                    w="100%"
                  >
                    <Input
                      id="billing_address.phone"
                      {...register("order.billing_address.phone", {
                        required: t("Checkout.phoneRequired")
                      })}
                      variant="subtle"
                      placeholder={t("Checkout.delivery.phone")}
                      border=".5px solid"
                      borderColor="ui.greyBorder"
                      borderRadius="4px"
                      type="text"
                      h="42px"
                    />
                    <CustomAsterix
                      fieldId="order.billing_address.phone"
                      zIndex={0}
                    />
                  </Field>

                </VStack>
              }

            </VStack>
            <VStack
              alignItems="flex-start"
              gap={0}
              mt={["36px", "36px", "36px", "0"]}
            >
              <Text
                fontSize="24px"
                lineHeight="30px"
                fontWeight={["400", "400", "300", "300"]}
              >
                {t("Checkout.orderSummary.title")}
              </Text>
              {items.map((item: CartItem, index) => (
                <Flex
                  w="full"
                  key={index}
                  mt={["24px", "24px", "24px", "16px"]}
                  gap="16px"
                >
                  <Image
                    src={`${OpenAPI.BASE}/media/${item.display.image}`}
                    maxH="224px"
                  >

                  </Image>
                  <VStack
                    w="full"
                    alignItems="flex-start"
                    justifyContent="space-between"
                  >
                    <VStack
                      alignItems="flex-start"
                      gap={0}
                    >
                      <Text>
                        {item.type === 'product' && `${item.display.category?.[titleKey]}/ `}
                        {item.display[titleKey]}
                      </Text>
                      {item.type === 'product' && (
                        <Text
                          mt={["8px", "8px", "16px", "16px"]}
                        >
                          {item.display[descriptionKey]}
                        </Text>
                      )}
                      <Box mt={["8px", "8px", "16px", "16px"]}>
                        {item.type === "product" && item.size && (
                          <Text>
                            {t("Checkout.size")}: {item.size}
                          </Text>
                        )}
                      </Box>

                    </VStack>
                    <Flex
                      w="full"
                      justifyContent="space-between"
                    >
                      <ProductCounter
                        count={item.qty}
                        cartItemId={item.id}
                      />
                      <Text>{currency.symbol}{getItemPrice(item.display, currency, item.qty)}</Text>
                    </Flex>
                  </VStack>
                </Flex>
              ))}

              <VStack
                alignItems="flex-start"
                w="100%"
                mt={["24px", "24px", "60px", "60px"]}
              >
                <Flex
                  justifyContent="space-between"
                  w="full"
                  fontSize="16px"
                >
                  <Box>{t("Checkout.orderSummary.subtotal")}</Box>
                  <Box>{t("CartDialog.total")}: {currency.symbol + subtotal.toFixed(2)}</Box>
                </Flex>
                <Flex
                  justifyContent="space-between"
                  w="full"
                  fontSize="16px"
                >
                  <Box>{t("Checkout.orderSummary.shipping")}</Box>
                  <Box>{shippingMethod === "ups_express"
                    ? (
                      currency.symbol + shippingCost.toFixed(2)
                    ) : (
                      <>{t("Checkout.orderSummary.freeDelivery")}</>
                    )}
                  </Box>
                </Flex>
                <Flex
                  justifyContent="space-between"
                  w="full"
                  fontSize="18px"
                >
                  <Box>{t("Checkout.orderSummary.total")}</Box>
                  <Flex
                    alignItems="center"
                    gap="6px"
                  >
                    <Mark
                      color="#BBBBBB"
                      fontSize={["12px", "12px", "14px", "14px",]}
                      textTransform="uppercase"
                    >
                      {currency.code}
                    </Mark>
                    {currency.symbol}
                    {total.toFixed(2)}
                  </Flex>
                </Flex>
              </VStack>
            </VStack>
          </Grid>

          <Grid
            templateColumns={["repeat(1, 1fr)", "repeat(1, 1fr)", "repeat(1, 1fr)", "repeat(2, 1fr)"]}
            gapX={["0", "0", "172px", "172px"]}
            mt={["24px", "24px", "24px", "33px"]}
          >
            <Box>
              <Text
                color="red"
                fontSize="12px"
                maxW="500px"
              >
                {t("Checkout.paymentRestrictions.AMEX")}
              </Text>
              <Button
                type="submit"
                loading={mutation.isPending}
                disabled={mutation.isPending || mutation.isSuccess}
                mt={["8px", "8px", "8px", "12px"]}
                w="100%"
              >
                {t("Checkout.reviewOrder")}
              </Button>
            </Box>
          </Grid>
        </form>
      </FormProvider>
    </Container>
  )
}
