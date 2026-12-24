import { z } from "zod"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef } from "react"
import { OrdersService } from "@/client"
import { Center, Heading, Spinner, Text, VStack } from "@chakra-ui/react"
import useCustomToast from "@/hooks/useCustomToast"
import { Button } from "@/components/ui/button"


const paymentPendingSchema = z.object({
  orderId: z.string().uuid(),
})

export const Route = createFileRoute(
  "/_main_layout/checkout/payment-pending"
)({
  validateSearch: paymentPendingSchema,
  component: PaymentPending,
})

const POLLING_INTERVAL = 2000
const MAX_CONSECUTIVE_ERRORS = 5

const SUCCESS_STATUSES = new Set<string>([
  "hold",
  "success",
])

const FAILURE_STATUSES = new Set<string>([
  "failure",
  "expired",
  "reversed",
])

function isTerminalStatus(status?: string): boolean {
  return (
    status !== undefined &&
    (SUCCESS_STATUSES.has(status) || FAILURE_STATUSES.has(status))
  )
}


function getFailureMessage(status?: string): string {
  switch (status) {
    case "reversed":
      return "Your payment was reversed."

    case "expired":
      return "Your payment session has expired."

    default:
      return "Your installment payment was not approved."
  }
}


function PaymentPending() {
  const { orderId } = Route.useSearch()
  const navigate = useNavigate()
  const { showErrorToast } = useCustomToast()

  const navigationHandled = useRef(false)

  const paymentQuery = useQuery({
    queryFn: () =>
      OrdersService.getPaymentStatus({ orderId }),
    queryKey: ["orders", "payment-status", orderId],
    refetchInterval: (query) => {
      const status = query.state.data?.payment_status

      // !!!
      // console.log("Payment status:", status)
      
      return isTerminalStatus(status)
        ? false
        : POLLING_INTERVAL
    },
    refetchIntervalInBackground: true,
    retry: 2,
    retryDelay: (attempt) =>
      Math.min(1000 * 2 ** attempt, 5000),

    staleTime: 0,
    gcTime: 1000 * 60 * 5,
  })

  // console.log("PAYMENT QUERY:", {
  //   orderId,
  //   data: paymentQuery.data,
  //   status: paymentQuery.status,
  //   fetchStatus: paymentQuery.fetchStatus,
  //   error: paymentQuery.error,
  // })

  const paymentStatus = paymentQuery.data?.payment_status

  const isSuccess =
    paymentStatus !== undefined &&
    SUCCESS_STATUSES.has(paymentStatus)

  const isFailure =
    paymentStatus !== undefined &&
    FAILURE_STATUSES.has(paymentStatus)

  useEffect(() => {
    if (navigationHandled.current || (!isSuccess && !isFailure)) {
      return
    }

    let cancelled = false

    queueMicrotask(() => {
      if (cancelled || navigationHandled.current) {
        return
      }

      navigationHandled.current = true

      if (isSuccess) {
        void navigate({
          to: "/thank-you",
          replace: true,
        })

        return
      }

      showErrorToast(getFailureMessage(paymentStatus))

      void navigate({
        to: "/",
        replace: true,
      })
    })

    // Important for React Strict Mode:
    // cancel the first scheduled effect during its development-only
    // setup/cleanup cycle.
    return () => {
      cancelled = true
    }
  }, [
    isSuccess,
    isFailure,
    paymentStatus,
    navigate,
    showErrorToast,
  ])

  const hasPersistentError =
    paymentQuery.isError &&
    paymentQuery.failureCount >= MAX_CONSECUTIVE_ERRORS

  if (hasPersistentError) {
    return (
      <Center minH="70vh" px={6}>
        <VStack gap={4} textAlign="center">
          <Heading size="lg">
            Unable to verify payment
          </Heading>

          <Text color="gray.500">
            We could not retrieve your payment status after several
            attempts. Your payment may still be processing.
            Please try again.
          </Text>

          <Button
            onClick={() => {
              void paymentQuery.refetch()
            }}
            loading={paymentQuery.isFetching}
            disabled={paymentQuery.isFetching}
          >
            Try again
          </Button>
        </VStack>
      </Center>
    )
  }


  return (
    <Center minH="70vh" px={6}>
      <VStack gap={5} textAlign="center">
        <Spinner size="xl" />

        <Heading size="lg">
          Waiting for payment confirmation
        </Heading>

        <Text color="gray.500">
          Please confirm your installment payment in the
          Monobank application.
        </Text>

        <Text fontSize="sm" color="gray.500">
          Do not close this page while your payment is being processed.
        </Text>

        {paymentQuery.isError && (
          <Text fontSize="sm" color="orange.500">
            Temporarily unable to retrieve payment status.
            Retrying automatically...
          </Text>
        )}
      </VStack>
    </Center>
  )
}