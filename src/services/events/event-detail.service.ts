import axios, { type AxiosRequestConfig, type Method } from 'axios';
import type { Booking } from '@/types';
import { apiClient } from '@/services/api/client';

export type EventDetailBooking = Booking & {
  payment_status?: string | null;
  refund_status?: string | null;
  refund_reference?: string | null;
  proof_submitted_at?: string | null;
  proof_image_url?: string | null;
  transaction_reference?: string | null;
  payment_provider?: string | null;
  review_note?: string | null;
  guided_ride_request_id?: string | null;
};

export type EventBookingResponse = {
  booking: EventDetailBooking | null;
  legacy_joined: boolean;
};

export type EventPaymentReview = {
  booking_id: string;
  booking_status: string;
  refund_status: string | null;
  refund_reference: string | null;
  participant_name: string | null;
  participant_email: string;
  participant_phone: string | null;
  participant_city: string | null;
  total_price_npr: number;
  payment_id: string | null;
  payment_provider: string | null;
  payment_status: string | null;
  transaction_uuid: string | null;
  gateway_status: string | null;
  paid_at: string | null;
  transaction_reference: string | null;
  proof_image_url: string | null;
  proof_submitted_at: string | null;
  review_note: string | null;
  verified_at: string | null;
};

export type GuidedRidePaymentInfo = {
  qr_image_url: string;
  payment_note: string;
};

type ApiErrorBody = { error?: string };

async function requestEventApi<T>(
  url: string,
  method: Method = 'GET',
  data?: unknown,
  signal?: AbortSignal,
  fallbackMessage = 'Event request failed.'
): Promise<T> {
  try {
    const config: AxiosRequestConfig = { url, method, data, signal };
    const response = await apiClient.request<T>(config);
    return response.data;
  } catch (error) {
    if (signal?.aborted) throw error;
    if (axios.isAxiosError(error)) {
      const body = error.response?.data as ApiErrorBody | undefined;
      throw new Error(body?.error || fallbackMessage);
    }
    throw new Error(fallbackMessage);
  }
}

export async function fetchEventBooking(eventId: string, signal?: AbortSignal) {
  return requestEventApi<EventBookingResponse>(
    `/api/events/${eventId}/bookings`, 'GET', undefined, signal, 'Failed to load your booking.'
  );
}

export async function fetchEventPaymentReviews(eventId: string, signal?: AbortSignal) {
  const result = await requestEventApi<{ bookings?: EventPaymentReview[] }>(
    `/api/events/${eventId}/bookings/review`, 'GET', undefined, signal, 'Failed to load payment reviews.'
  );
  return result.bookings || [];
}

export async function fetchGuidedRidePaymentInfo(requestId: string, signal?: AbortSignal) {
  const result = await requestEventApi<{ payment: GuidedRidePaymentInfo }>(
    `/api/participants/me/guided-rides/${requestId}/payment-info`,
    'GET',
    undefined,
    signal,
    'Could not load LocoXperts payment QR.'
  );
  return result.payment;
}

export async function createEventBooking(eventId: string) {
  return requestEventApi<{ success?: boolean }>(
    `/api/events/${eventId}/bookings`, 'POST', { spots: 1 }, undefined, 'Failed to join event.'
  );
}

export async function cancelEventBooking(bookingId: string) {
  return requestEventApi<{ refund_npr?: number }>(
    `/api/bookings/${bookingId}/cancel`, 'POST', undefined, undefined, 'Failed to cancel booking.'
  );
}

export async function migrateLegacyEventBooking(eventId: string) {
  return requestEventApi<{ success?: boolean }>(
    `/api/events/${eventId}/bookings/migrate`, 'POST', undefined, undefined, 'Failed to enable payment for this event.'
  );
}

export type EsewaCheckout = { checkout_url: string; fields: Record<string, string> };

export async function initiateEventEsewaPayment(bookingId: string) {
  return requestEventApi<EsewaCheckout>(
    '/api/payments/esewa/initiate', 'POST', { booking_id: bookingId }, undefined, 'Unable to start eSewa payment.'
  );
}

export async function submitEventPaymentProof(input: {
  bookingId: string;
  transaction_reference: string;
  proof_image_url: string;
}) {
  return requestEventApi<{ success?: boolean }>(
    `/api/bookings/${input.bookingId}/payment-proof`,
    'POST',
    { transaction_reference: input.transaction_reference, proof_image_url: input.proof_image_url },
    undefined,
    'Failed to submit payment proof.'
  );
}

export async function reviewEventPayment(input: {
  paymentId: string;
  action: 'approve' | 'reject';
}) {
  return requestEventApi<{ payment?: { paid_at?: string; verified_at?: string } }>(
    `/api/payments/${input.paymentId}/review`,
    'PATCH',
    {
      action: input.action,
      review_note: input.action === 'approve'
        ? 'Payment proof verified manually.'
        : 'Payment proof rejected. Please re-submit with clear screenshot.',
    },
    undefined,
    'Failed to review payment.'
  );
}

export async function requestEventBookingPayment(eventId: string, bookingId: string) {
  return requestEventApi<{ skipped?: boolean }>(
    `/api/events/${eventId}/bookings/request-payment`,
    'POST',
    { booking_id: bookingId },
    undefined,
    'Failed to send payment request.'
  );
}

export async function updateEventPaymentQr(eventId: string, qrImageUrl: string) {
  return requestEventApi<{ event?: unknown }>(
    `/api/events/${eventId}`, 'PATCH', { qr_image_url: qrImageUrl }, undefined, 'Failed to upload QR.'
  );
}
