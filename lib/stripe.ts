import Stripe from "stripe";

let _stripe: Stripe | null = null;
let _stripeKey: string | null = null;

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    _stripe = null;
    _stripeKey = null;
    return null;
  }
  if (_stripe && _stripeKey === key) return _stripe;
  _stripe = new Stripe(key);
  _stripeKey = key;
  return _stripe;
}

// Backwards compat for existing imports
export const stripe = {
  checkout: {
    sessions: {
      create: async (
        params: Stripe.Checkout.SessionCreateParams,
        options?: Stripe.RequestOptions
      ) => {
        const s = getStripe();
        if (!s) throw new Error("Stripe not configured");
        return s.checkout.sessions.create(params, options);
      },
      list: async (
        params?: Stripe.Checkout.SessionListParams,
        options?: Stripe.RequestOptions
      ) => {
        const s = getStripe();
        if (!s) throw new Error("Stripe not configured");
        return s.checkout.sessions.list(params, options);
      },
    },
  },
};
