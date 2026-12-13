// Reserved for 09-B and 10. These ports intentionally have no live implementation.
export interface ExternalIdentity {
  provider: 'email' | 'kakao' | 'naver';
  subject: string;
}
export interface Session {
  accountId: string;
  roles: ('reviewer' | 'business' | 'admin')[];
  organizationId?: string;
  expiresAt: string;
}
export interface AuthPort {
  signIn(email: string, password: string): Promise<ExternalIdentity>;
  beginOAuth(provider: 'kakao' | 'naver', state: string, redirectUri: string): Promise<URL>;
  callback(code: string, state: string, verifier: string): Promise<ExternalIdentity>;
  linkAccount(identity: ExternalIdentity, accountId: string): Promise<void>;
  verifySession(cookie: string): Promise<Session>;
  revokeSession(id: string): Promise<void>;
  logout(cookie: string): Promise<void>;
}
export interface Checkout {
  organizationId: string;
  productId: string;
  productVersion: number;
  campaignId: string;
  orderId: string;
  amountKRW: number;
}
export interface Transaction extends Checkout {
  paymentKey: string;
  idempotencyKey: string;
}
export type PaymentResult =
  | { mock: true; verified: false; status: 'SIMULATED' }
  | { mock: false; verified: true; status: 'pending' | 'paid' | 'cancelled' | 'partial' | 'failed';
      paymentKey: string; orderId: string; amountKRW: number; refundedKRW: number };
export interface PaymentPort {
  prepareCheckout(order: Checkout): Promise<PaymentResult>;
  confirmPayment(payment: Transaction): Promise<PaymentResult>;
  lookupPayment(payment: Transaction): Promise<PaymentResult>;
  cancelPayment(payment: Transaction & { refundId: string; refundKRW: number }): Promise<PaymentResult>;
  normalizePaymentStatus(raw: unknown): Promise<PaymentResult>;
  verifyWebhook(raw: unknown): Promise<PaymentResult>;
  reconcilePayment(payment: Transaction): Promise<PaymentResult>;
}
