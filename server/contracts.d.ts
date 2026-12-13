// Server-only boundaries. The checkout contract remains reserved for Phase 10.
export interface ExternalIdentity {
  provider: 'email' | 'kakao' | 'naver';
  subject: string;
}
export interface SessionActor {
  id: string;
  nickname: string;
  role: 'reviewer' | 'business' | 'admin';
  organization_id?: string;
  verification?: 'pending' | 'verified';
}
export interface AuthPort<Request, Response, Tx> {
  request(req: Request, res: Response, action: string, body: Record<string, unknown>): Promise<unknown>;
  callback(req: Request, res: Response, url: URL, provider: 'kakao' | 'naver'): Promise<void>;
  actor(tx: Tx, req: Request, path: string, required: boolean): Promise<SessionActor | null>;
  bootstrap(email: string): Promise<void>;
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
