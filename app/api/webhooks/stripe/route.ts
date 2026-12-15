import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { getPrismaClient } from "@/lib/prisma";
import {
  isHandledStripeEventType,
  processStripeWebhookEvent,
  type WebhookPrismaClient,
} from "@/lib/stripe-webhook";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const stripe = getStripe();
  if (!stripe) {
    return new NextResponse("Stripe not configured", { status: 503 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return new NextResponse("Stripe webhook secret not configured", {
      status: 503,
    });
  }

  const signature = (await headers()).get("stripe-signature");
  if (!signature) {
    return new NextResponse("Webhook Error: Missing stripe-signature header", {
      status: 400,
    });
  }

  const body = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    console.error(`Webhook signature verification failed: ${msg}`);
    return new NextResponse(`Webhook Error: ${msg}`, { status: 400 });
  }

  if (!isHandledStripeEventType(event.type)) {
    console.log(`Unhandled event type ${event.type}`);
    return new NextResponse("Success", { status: 200 });
  }

  if (!process.env.DATABASE_URL) {
    return new NextResponse("Database not configured", { status: 503 });
  }

  let prisma: ReturnType<typeof getPrismaClient>;
  try {
    prisma = getPrismaClient();
  } catch {
    return new NextResponse("Database not configured", { status: 503 });
  }

  try {
    await processStripeWebhookEvent(
      event,
      prisma as unknown as WebhookPrismaClient
    );
  } catch (dbError) {
    console.error(
      `Database update failed during webhook (${event.type}):`,
      dbError
    );
    return new NextResponse("Database Error", { status: 500 });
  }

  return new NextResponse("Success", { status: 200 });
}
